import { and, asc, eq, max, ne } from "@avuny/db"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appTypes,
  appCatalogSnapshotWidgets,
  businessApplicationModes,
  businessApplicationVersionModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModules,
  businessApplicationVersions,
  businessApplicationVersionSections,
  businessApplicationVersionWidgetAssignments,
  businessApplications,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
  type AppModuleCatalogEntry,
  type AppWidgetCatalogEntry,
} from "@avuny/contracts/app-catalog"
import {
  BA_DESCRIPTION_MAX_LENGTH,
  BA_LABEL_MAX_LENGTH,
  PLATFORM_AUDIT_ACTIONS,
  PlatformBusinessApplicationErrorCode as Code,
  validateBaVersionComposition,
  withSnapshotRowStatus,
  type BaApplicationSummary,
  type BaModeUpsert,
  type BaSectionUpsert,
  type BaValidationProblem,
  type BaVersionComposition,
  type BaVersionDetail,
  type BaVersionSummary,
  type PlatformBaApplicationClone,
  type PlatformBaApplicationCreate,
  type PlatformBaApplicationUpdate,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import type { TranslationErrorCode } from "@avuny/contracts/translations"
import { planCatalogFieldWrite } from "../platform-admin/platform-catalog-translations.js"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Business Application editor service (#733, SPEC sections 3, 6 and 7). Platform
 * admins compose the code-owned catalog (`app-catalog`) into applications and
 * publish immutable numbered versions. The editor never creates routes,
 * permissions, products or widgets; it selects registered keys (SPEC 2.1).
 *
 * Publish validates against the CURRENT catalog snapshot generation (SPEC 5.3,
 * seeded by #785) and pins its id on the version; drafts keep no pin.
 */

type R<T> = Result<T, Code | TranslationErrorCode>

const Ctx = { resource: "platform-business-application" }

/* ---------- mappers ---------- */

const toApplicationSummary = (
  r: typeof businessApplications.$inferSelect
): BaApplicationSummary => ({
  id: r.id,
  key: r.key,
  // Map first, legacy column as fallback through the switch (#2073).
  label: { en: r.labelEn, ar: r.labelTranslations?.ar ?? r.labelAr },
  description: {
    en: r.descriptionEn,
    ar: r.descriptionTranslations?.ar ?? r.descriptionAr,
  },
  labelTranslations: r.labelTranslations ?? {},
  descriptionTranslations: r.descriptionTranslations ?? {},
  icon: r.icon,
  status: r.status,
  appTypeId: r.appTypeId,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

const toVersionSummary = (
  r: typeof businessApplicationVersions.$inferSelect
): BaVersionSummary => ({
  id: r.id,
  applicationId: r.applicationId,
  status: r.status,
  versionNumber: r.versionNumber,
  publishReason: r.publishReason,
  publishedAt: r.publishedAt?.toISOString() ?? null,
  publishedBy: r.publishedBy,
  catalogSnapshotId: r.catalogSnapshotId ?? null,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

/* ---------- loads ---------- */

async function loadApplication(db: DB, applicationId: string) {
  const rows = await db
    .select()
    .from(businessApplications)
    .where(eq(businessApplications.id, applicationId))
    .limit(1)
  return rows[0] ?? null
}

/**
 * The app type named on create/update must exist and be active (#1772).
 * Null/omitted is "not classified yet" and always allowed.
 */
async function checkAppType(
  db: DB,
  appTypeId: string | null | undefined
): Promise<R<null>> {
  if (!appTypeId) return ok({ data: null })
  const [type] = await db
    .select({ isActive: appTypes.isActive })
    .from(appTypes)
    .where(eq(appTypes.id, appTypeId))
    .limit(1)
  if (!type)
    return fail({ error: Code.APP_TYPE_NOT_FOUND, msg: "App type not found" })
  if (!type.isActive)
    return fail({
      error: Code.APP_TYPE_INACTIVE,
      msg: "An inactive app type cannot be given to an application",
    })
  return ok({ data: null })
}

async function loadVersion(db: DB, versionId: string) {
  const rows = await db
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.id, versionId))
    .limit(1)
  return rows[0] ?? null
}

/** The editable draft, or null when none exists. */
async function loadDraft(db: DB, applicationId: string) {
  const rows = await db
    .select()
    .from(businessApplicationVersions)
    .where(
      and(
        eq(businessApplicationVersions.applicationId, applicationId),
        eq(businessApplicationVersions.status, "draft")
      )
    )
    .limit(1)
  return rows[0] ?? null
}

/** The composition of one version, keyed by stable mode/section keys. */
async function loadComposition(db: DB, versionId: string) {
  const moduleRows = await db
    .select()
    .from(businessApplicationVersionModules)
    .where(eq(businessApplicationVersionModules.versionId, versionId))
  const modeRows = await db
    .select({
      versionMode: businessApplicationVersionModes,
      identity: businessApplicationModes,
    })
    .from(businessApplicationVersionModes)
    .innerJoin(
      businessApplicationModes,
      eq(businessApplicationVersionModes.modeId, businessApplicationModes.id)
    )
    .where(eq(businessApplicationVersionModes.versionId, versionId))
    .orderBy(asc(businessApplicationVersionModes.sortOrder))
  const versionModeIds = modeRows.map((r) => r.versionMode.id)
  const sectionRows = versionModeIds.length
    ? await db
        .select()
        .from(businessApplicationVersionSections)
        .orderBy(asc(businessApplicationVersionSections.sortOrder))
    : []
  const sections = sectionRows.filter((s) =>
    versionModeIds.includes(s.versionModeId)
  )
  const sectionIds = sections.map((s) => s.id)
  const assignmentRows = sectionIds.length
    ? await db
        .select()
        .from(businessApplicationVersionModuleAssignments)
        .orderBy(asc(businessApplicationVersionModuleAssignments.sortOrder))
    : []
  const assignments = assignmentRows.filter((a) =>
    sectionIds.includes(a.versionSectionId)
  )
  const widgetRows = versionModeIds.length
    ? await db
        .select()
        .from(businessApplicationVersionWidgetAssignments)
        .orderBy(asc(businessApplicationVersionWidgetAssignments.sortOrder))
    : []
  const widgets = widgetRows.filter((w) =>
    versionModeIds.includes(w.versionModeId)
  )

  const modeKeyById = new Map(
    modeRows.map((r) => [r.versionMode.id, r.identity.key] as const)
  )
  const sectionById = new Map(
    sections.map(
      (s) => [s.id, { key: s.key, modeId: s.versionModeId }] as const
    )
  )

  return {
    moduleKeys: moduleRows.map((m) => m.moduleKey),
    modes: modeRows.map((r) => ({
      key: r.identity.key,
      // Map first, legacy column as fallback through the switch (#2073).
      label: {
        en: r.versionMode.labelEn,
        ar: r.versionMode.labelTranslations?.ar ?? r.versionMode.labelAr,
      },
      labelTranslations: r.versionMode.labelTranslations ?? {},
      icon: r.versionMode.icon,
      order: r.versionMode.sortOrder,
      layout: r.versionMode.layout,
      isDefault: r.versionMode.isDefault,
      retired: r.identity.status === "retired",
    })),
    sections: sections.map((s) => ({
      modeKey: modeKeyById.get(s.versionModeId) ?? "",
      key: s.key,
      label: { en: s.labelEn, ar: s.labelTranslations?.ar ?? s.labelAr },
      labelTranslations: s.labelTranslations ?? {},
      icon: s.icon,
      order: s.sortOrder,
    })),
    moduleAssignments: assignments.map((a) => {
      const section = sectionById.get(a.versionSectionId)
      return {
        modeKey: section ? (modeKeyById.get(section.modeId) ?? "") : "",
        sectionKey: section?.key ?? "",
        moduleKey: a.moduleKey,
        order: a.sortOrder,
      }
    }),
    widgetAssignments: widgets.map((w) => ({
      modeKey: modeKeyById.get(w.versionModeId) ?? "",
      widgetKey: w.widgetKey,
      size: w.size,
      order: w.sortOrder,
    })),
  }
}

async function loadVersionDetail(
  db: DB,
  version: typeof businessApplicationVersions.$inferSelect
): Promise<BaVersionDetail> {
  const composition = await loadComposition(db, version.id)
  return {
    ...toVersionSummary(version),
    ...composition,
    lastValidationReport: version.lastValidationReport ?? null,
  }
}

/* ---------- application CRUD ---------- */

export async function listApplications(
  db: DB
): Promise<R<{ applications: BaApplicationSummary[] }>> {
  const rows = await db
    .select()
    .from(businessApplications)
    .orderBy(asc(businessApplications.createdAt))
  return ok({ data: { applications: rows.map(toApplicationSummary) } })
}

export async function getApplication(
  db: DB,
  applicationId: string
): Promise<
  R<{ application: BaApplicationSummary; versions: BaVersionSummary[] }>
> {
  const app = await loadApplication(db, applicationId)
  if (!app)
    return fail({
      error: Code.APPLICATION_NOT_FOUND,
      msg: "Application not found",
    })
  const versions = await db
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.applicationId, applicationId))
    .orderBy(asc(businessApplicationVersions.createdAt))
  return ok({
    data: {
      application: toApplicationSummary(app),
      versions: versions.map(toVersionSummary),
    },
  })
}

export async function createApplication(
  db: DB,
  admin: PlatformAdmin,
  input: PlatformBaApplicationCreate,
  ctx: RequestContext
): Promise<R<{ application: BaApplicationSummary; draft: BaVersionSummary }>> {
  const existing = await db
    .select({ id: businessApplications.id })
    .from(businessApplications)
    .where(eq(businessApplications.key, input.key))
    .limit(1)
  if (existing.length)
    return fail({
      error: Code.APPLICATION_KEY_TAKEN,
      msg: `An application with key ${input.key} already exists`,
    })
  const typeCheck = await checkAppType(db, input.appTypeId)
  if (!typeCheck.success) return typeCheck
  const label = planCatalogFieldWrite({
    base: input.label.en,
    legacyAr: input.label.ar,
    map: input.labelTranslations,
    maxLength: BA_LABEL_MAX_LENGTH,
    field: "label",
  })
  if (!label.ok) return fail({ error: label.error, msg: label.msg })
  const description = planCatalogFieldWrite({
    base: input.description.en,
    legacyAr: input.description.ar,
    map: input.descriptionTranslations,
    maxLength: BA_DESCRIPTION_MAX_LENGTH,
    field: "description",
  })
  if (!description.ok)
    return fail({ error: description.error, msg: description.msg })

  const out = await db.transaction(async (tx) => {
    const [app] = await tx
      .insert(businessApplications)
      .values({
        key: input.key,
        labelEn: label.base,
        labelAr: label.legacyAr,
        labelTranslations: label.translations,
        descriptionEn: description.base,
        descriptionAr: description.legacyAr,
        descriptionTranslations: description.translations,
        icon: input.icon,
        appTypeId: input.appTypeId ?? null,
        createdBy: admin.id,
      })
      .returning()
    if (!app) throw new Error("insert returned no row")
    const [draft] = await tx
      .insert(businessApplicationVersions)
      .values({ applicationId: app.id, status: "draft" })
      .returning()
    if (!draft) throw new Error("insert returned no row")
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_APPLICATION_CREATED,
      resource: Ctx.resource,
      resourceId: app.id,
      after: { key: app.key, label: input.label },
      ipAddress: ctx.ipAddress,
    })
    return { app, draft }
  })
  return ok({
    data: {
      application: toApplicationSummary(out.app),
      draft: toVersionSummary(out.draft),
    },
  })
}

export async function updateApplication(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  input: PlatformBaApplicationUpdate,
  ctx: RequestContext
): Promise<R<{ application: BaApplicationSummary }>> {
  const app = await loadApplication(db, applicationId)
  if (!app)
    return fail({
      error: Code.APPLICATION_NOT_FOUND,
      msg: "Application not found",
    })
  if (app.status === "retired")
    return fail({
      error: Code.APPLICATION_RETIRED,
      msg: "A retired application cannot be edited",
    })
  const typeCheck = await checkAppType(db, input.appTypeId)
  if (!typeCheck.success) return typeCheck
  const label = planCatalogFieldWrite({
    base: input.label.en,
    legacyAr: input.label.ar,
    map: input.labelTranslations,
    existing: app.labelTranslations ?? {},
    maxLength: BA_LABEL_MAX_LENGTH,
    field: "label",
  })
  if (!label.ok) return fail({ error: label.error, msg: label.msg })
  const description = planCatalogFieldWrite({
    base: input.description.en,
    legacyAr: input.description.ar,
    map: input.descriptionTranslations,
    existing: app.descriptionTranslations ?? {},
    maxLength: BA_DESCRIPTION_MAX_LENGTH,
    field: "description",
  })
  if (!description.ok)
    return fail({ error: description.error, msg: description.msg })
  const before = toApplicationSummary(app)
  const [updated] = await db
    .update(businessApplications)
    .set({
      labelEn: label.base,
      labelAr: label.legacyAr,
      labelTranslations: label.translations,
      descriptionEn: description.base,
      descriptionAr: description.legacyAr,
      descriptionTranslations: description.translations,
      icon: input.icon,
      // Omitted leaves the type alone; null clears it (#1772).
      ...(input.appTypeId !== undefined ? { appTypeId: input.appTypeId } : {}),
    })
    .where(eq(businessApplications.id, applicationId))
    .returning()
  if (!updated) throw new Error("insert returned no row")
  await writePlatformAudit(db, {
    adminId: admin.id,
    action: PLATFORM_AUDIT_ACTIONS.BA_APPLICATION_UPDATED,
    resource: Ctx.resource,
    resourceId: applicationId,
    before: {
      label: before.label,
      icon: before.icon,
      appTypeId: before.appTypeId,
    },
    after: {
      label: input.label,
      icon: input.icon,
      appTypeId: updated.appTypeId,
    },
    ipAddress: ctx.ipAddress,
  })
  return ok({ data: { application: toApplicationSummary(updated) } })
}

const setApplicationStatus = async (
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  status: "archived" | "retired",
  action: string,
  ctx: RequestContext
): Promise<R<{ application: BaApplicationSummary }>> => {
  const app = await loadApplication(db, applicationId)
  if (!app)
    return fail({
      error: Code.APPLICATION_NOT_FOUND,
      msg: "Application not found",
    })
  if (app.status === "retired")
    return fail({
      error: Code.APPLICATION_RETIRED,
      msg: "A retired application is terminal",
    })
  const [updated] = await db
    .update(businessApplications)
    .set({ status })
    .where(eq(businessApplications.id, applicationId))
    .returning()
  if (!updated) throw new Error("insert returned no row")
  await writePlatformAudit(db, {
    adminId: admin.id,
    action,
    resource: Ctx.resource,
    resourceId: applicationId,
    before: { status: app.status },
    after: { status },
    ipAddress: ctx.ipAddress,
  })
  return ok({ data: { application: toApplicationSummary(updated) } })
}

export const archiveApplication = (
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  ctx: RequestContext
) =>
  setApplicationStatus(
    db,
    admin,
    applicationId,
    "archived",
    PLATFORM_AUDIT_ACTIONS.BA_APPLICATION_ARCHIVED,
    ctx
  )

export const retireApplication = (
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  ctx: RequestContext
) =>
  setApplicationStatus(
    db,
    admin,
    applicationId,
    "retired",
    PLATFORM_AUDIT_ACTIONS.BA_APPLICATION_RETIRED,
    ctx
  )

export async function cloneApplication(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  input: PlatformBaApplicationClone,
  ctx: RequestContext
): Promise<R<{ application: BaApplicationSummary; draft: BaVersionSummary }>> {
  const source = await loadApplication(db, applicationId)
  if (!source)
    return fail({
      error: Code.APPLICATION_NOT_FOUND,
      msg: "Application not found",
    })
  const taken = await db
    .select({ id: businessApplications.id })
    .from(businessApplications)
    .where(eq(businessApplications.key, input.key))
    .limit(1)
  if (taken.length)
    return fail({
      error: Code.APPLICATION_KEY_TAKEN,
      msg: `An application with key ${input.key} already exists`,
    })

  // Clone the draft when one exists, otherwise the latest published version.
  const sourceVersion =
    (await loadDraft(db, applicationId)) ??
    (
      await db
        .select()
        .from(businessApplicationVersions)
        .where(
          and(
            eq(businessApplicationVersions.applicationId, applicationId),
            ne(businessApplicationVersions.status, "draft")
          )
        )
        .orderBy(asc(businessApplicationVersions.versionNumber))
        .limit(1)
    ).at(-1) ??
    null

  const label = planCatalogFieldWrite({
    base: input.label.en,
    legacyAr: input.label.ar,
    map: input.labelTranslations,
    maxLength: BA_LABEL_MAX_LENGTH,
    field: "label",
  })
  if (!label.ok) return fail({ error: label.error, msg: label.msg })

  const out = await db.transaction(async (tx) => {
    const [app] = await tx
      .insert(businessApplications)
      .values({
        key: input.key,
        labelEn: label.base,
        labelAr: label.legacyAr,
        labelTranslations: label.translations,
        descriptionEn: source.descriptionEn,
        descriptionAr: source.descriptionAr,
        // The clone carries the source description, map included (#2073).
        descriptionTranslations: source.descriptionTranslations ?? {},
        icon: source.icon,
        createdBy: admin.id,
      })
      .returning()
    if (!app) throw new Error("insert returned no row")
    const [draft] = await tx
      .insert(businessApplicationVersions)
      .values({ applicationId: app.id, status: "draft" })
      .returning()
    if (!draft) throw new Error("insert returned no row")

    if (sourceVersion) {
      const composition = await loadComposition(tx, sourceVersion.id)
      if (composition.moduleKeys.length)
        await tx.insert(businessApplicationVersionModules).values(
          composition.moduleKeys.map((moduleKey) => ({
            versionId: draft.id,
            moduleKey,
          }))
        )
      // Mode identities persist with their keys (SPEC 6.1).
      for (const mode of composition.modes) {
        const [identity] = await tx
          .insert(businessApplicationModes)
          .values({
            applicationId: app.id,
            key: mode.key,
            status: mode.retired ? "retired" : "active",
          })
          .returning()
        if (!identity) throw new Error("insert returned no row")
        const [versionMode] = await tx
          .insert(businessApplicationVersionModes)
          .values({
            versionId: draft.id,
            modeId: identity.id,
            labelEn: mode.label.en,
            labelAr: mode.label.ar,
            labelTranslations: mode.labelTranslations ?? { ar: mode.label.ar },
            icon: mode.icon,
            sortOrder: mode.order,
            layout: mode.layout,
            isDefault: mode.isDefault,
          })
          .returning()
        if (!versionMode) throw new Error("insert returned no row")
        for (const section of composition.sections.filter(
          (s) => s.modeKey === mode.key
        )) {
          const [row] = await tx
            .insert(businessApplicationVersionSections)
            .values({
              versionModeId: versionMode.id,
              key: section.key,
              labelEn: section.label.en,
              labelAr: section.label.ar,
              labelTranslations:
                section.labelTranslations ?? { ar: section.label.ar },
              icon: section.icon,
              sortOrder: section.order,
            })
            .returning()
          if (!row) throw new Error("insert returned no row")
          const sectionAssignments = composition.moduleAssignments.filter(
            (a) => a.modeKey === mode.key && a.sectionKey === section.key
          )
          if (sectionAssignments.length)
            await tx.insert(businessApplicationVersionModuleAssignments).values(
              sectionAssignments.map((a) => ({
                versionSectionId: row.id,
                moduleKey: a.moduleKey,
                sortOrder: a.order,
              }))
            )
        }
        const modeWidgets = composition.widgetAssignments.filter(
          (w) => w.modeKey === mode.key
        )
        if (modeWidgets.length)
          await tx.insert(businessApplicationVersionWidgetAssignments).values(
            modeWidgets.map((w) => ({
              versionModeId: versionMode.id,
              widgetKey: w.widgetKey,
              size: w.size,
              sortOrder: w.order,
            }))
          )
      }
    }

    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_APPLICATION_CLONED,
      resource: Ctx.resource,
      resourceId: app.id,
      before: { sourceApplicationId: applicationId, sourceKey: source.key },
      after: { key: app.key, label: input.label },
      ipAddress: ctx.ipAddress,
    })
    return { app, draft }
  })
  return ok({
    data: {
      application: toApplicationSummary(out.app),
      draft: toVersionSummary(out.draft),
    },
  })
}

/* ---------- draft editing ---------- */

/**
 * The draft the editor works on. When none exists, one is cloned from the latest
 * published version (SPEC 6.2: changes create a new draft; published versions are
 * never edited).
 */
async function ensureDraft(
  db: DB,
  app: typeof businessApplications.$inferSelect
): Promise<typeof businessApplicationVersions.$inferSelect | null> {
  const existing = await loadDraft(db, app.id)
  if (existing) return existing
  const published = (
    await db
      .select()
      .from(businessApplicationVersions)
      .where(
        and(
          eq(businessApplicationVersions.applicationId, app.id),
          eq(businessApplicationVersions.status, "published")
        )
      )
      .orderBy(asc(businessApplicationVersions.versionNumber))
  ).at(-1)
  const [draft] = await db
    .insert(businessApplicationVersions)
    .values({ applicationId: app.id, status: "draft" })
    .returning()
  if (!draft) throw new Error("insert returned no row")
  if (published) {
    // Clone inside the same request; small enough that a nested copy is fine.
    const composition = await loadComposition(db, published.id)
    if (composition.moduleKeys.length)
      await db.insert(businessApplicationVersionModules).values(
        composition.moduleKeys.map((moduleKey) => ({
          versionId: draft.id,
          moduleKey,
        }))
      )
    for (const mode of composition.modes) {
      const identity = (
        await db
          .select()
          .from(businessApplicationModes)
          .where(
            and(
              eq(businessApplicationModes.applicationId, app.id),
              eq(businessApplicationModes.key, mode.key)
            )
          )
          .limit(1)
      )[0]
      if (!identity) continue
      const [versionMode] = await db
        .insert(businessApplicationVersionModes)
        .values({
          versionId: draft.id,
          modeId: identity.id,
          labelEn: mode.label.en,
          labelAr: mode.label.ar,
          labelTranslations: mode.labelTranslations ?? { ar: mode.label.ar },
          icon: mode.icon,
          sortOrder: mode.order,
          layout: mode.layout,
          isDefault: mode.isDefault,
        })
        .returning()
      if (!versionMode) throw new Error("insert returned no row")
      for (const section of composition.sections.filter(
        (s) => s.modeKey === mode.key
      )) {
        const [row] = await db
          .insert(businessApplicationVersionSections)
          .values({
            versionModeId: versionMode.id,
            key: section.key,
            labelEn: section.label.en,
            labelAr: section.label.ar,
            labelTranslations:
              section.labelTranslations ?? { ar: section.label.ar },
            icon: section.icon,
            sortOrder: section.order,
          })
          .returning()
        if (!row) throw new Error("insert returned no row")
        const rows = composition.moduleAssignments.filter(
          (a) => a.modeKey === mode.key && a.sectionKey === section.key
        )
        if (rows.length)
          await db.insert(businessApplicationVersionModuleAssignments).values(
            rows.map((a) => ({
              versionSectionId: row.id,
              moduleKey: a.moduleKey,
              sortOrder: a.order,
            }))
          )
      }
      const widgets = composition.widgetAssignments.filter(
        (w) => w.modeKey === mode.key
      )
      if (widgets.length)
        await db.insert(businessApplicationVersionWidgetAssignments).values(
          widgets.map((w) => ({
            versionModeId: versionMode.id,
            widgetKey: w.widgetKey,
            size: w.size,
            sortOrder: w.order,
          }))
        )
    }
  }
  return draft
}

type DraftCtx = {
  app: typeof businessApplications.$inferSelect
  draft: typeof businessApplicationVersions.$inferSelect
}

async function draftContext(
  db: DB,
  applicationId: string
): Promise<Result<DraftCtx, Code>> {
  const app = await loadApplication(db, applicationId)
  if (!app)
    return fail({
      error: Code.APPLICATION_NOT_FOUND,
      msg: "Application not found",
    })
  if (app.status === "retired")
    return fail({
      error: Code.APPLICATION_RETIRED,
      msg: "A retired application cannot be edited",
    })
  const draft = await ensureDraft(db, app)
  if (!draft)
    return fail({
      error: Code.NO_EDITABLE_DRAFT,
      msg: "No editable draft exists",
    })
  return ok({ data: { app, draft } })
}

async function auditDraft(
  db: DB,
  admin: PlatformAdmin,
  draftId: string,
  change: Record<string, unknown>,
  ctx: RequestContext
) {
  await writePlatformAudit(db, {
    adminId: admin.id,
    action: PLATFORM_AUDIT_ACTIONS.BA_DRAFT_UPDATED,
    resource: Ctx.resource,
    resourceId: draftId,
    after: change,
    ipAddress: ctx.ipAddress,
  })
}

export async function getVersionDetail(
  db: DB,
  applicationId: string,
  versionId: string
): Promise<R<{ version: BaVersionDetail }>> {
  const version = await loadVersion(db, versionId)
  if (!version || version.applicationId !== applicationId)
    return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
  return ok({ data: { version: await loadVersionDetail(db, version) } })
}

export async function setDraftModules(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  moduleKeys: string[],
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const known = new Set(APP_MODULE_CATALOG.map((m) => m.key))
  const unknown = moduleKeys.filter((k) => !known.has(k))
  if (unknown.length)
    return fail({
      error: Code.UNKNOWN_MODULE_KEY,
      msg: `Unknown catalog module keys: ${unknown.join(", ")}`,
    })
  await db.transaction(async (tx) => {
    await tx
      .delete(businessApplicationVersionModules)
      .where(eq(businessApplicationVersionModules.versionId, dc.data.draft.id))
    if (moduleKeys.length)
      await tx.insert(businessApplicationVersionModules).values(
        moduleKeys.map((moduleKey) => ({
          versionId: dc.data.draft.id,
          moduleKey,
        }))
      )
  })
  await auditDraft(db, admin, dc.data.draft.id, { moduleKeys }, ctx)
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

export async function upsertDraftMode(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  input: Omit<BaModeUpsert, "key">,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const { app, draft } = dc.data
  let identity = (
    await db
      .select()
      .from(businessApplicationModes)
      .where(
        and(
          eq(businessApplicationModes.applicationId, app.id),
          eq(businessApplicationModes.key, modeKey)
        )
      )
      .limit(1)
  )[0]
  if (identity?.status === "retired")
    return fail({
      error: Code.MODE_KEY_RETIRED,
      msg: `Mode key ${modeKey} is retired and cannot be reused`,
    })
  const existingRow = identity
    ? (
        await db
          .select()
          .from(businessApplicationVersionModes)
          .where(
            and(
              eq(businessApplicationVersionModes.versionId, draft.id),
              eq(businessApplicationVersionModes.modeId, identity.id)
            )
          )
          .limit(1)
      )[0]
    : undefined
  // Dual-write (#2073), drafts only: the map must agree with `label`, a
  // disabled locale is refused, and a legacy-only rename preserves the
  // stored map. Planned before any write so a refusal writes nothing.
  const label = planCatalogFieldWrite({
    base: input.label.en,
    legacyAr: input.label.ar,
    map: input.labelTranslations,
    existing: existingRow?.labelTranslations ?? {},
    maxLength: BA_LABEL_MAX_LENGTH,
    field: "label",
  })
  if (!label.ok) return fail({ error: label.error, msg: label.msg })
  if (!identity) {
    ;[identity] = await db
      .insert(businessApplicationModes)
      .values({ applicationId: app.id, key: modeKey })
      .returning()
    if (!identity) throw new Error("insert returned no row")
  }
  if (existingRow) {
    await db
      .update(businessApplicationVersionModes)
      .set({
        labelEn: label.base,
        labelAr: label.legacyAr,
        labelTranslations: label.translations,
        icon: input.icon,
        sortOrder: input.order,
        layout: input.layout,
        isDefault: input.isDefault,
      })
      .where(eq(businessApplicationVersionModes.id, existingRow.id))
  } else {
    await db.insert(businessApplicationVersionModes).values({
      versionId: draft.id,
      modeId: identity.id,
      labelEn: label.base,
      labelAr: label.legacyAr,
      labelTranslations: label.translations,
      icon: input.icon,
      sortOrder: input.order,
      layout: input.layout,
      isDefault: input.isDefault,
    })
  }
  await auditDraft(db, admin, draft.id, { upsertMode: modeKey, ...input }, ctx)
  return getVersionDetail(db, applicationId, draft.id)
}

export async function removeDraftMode(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const { app, draft } = dc.data
  const identity = (
    await db
      .select()
      .from(businessApplicationModes)
      .where(
        and(
          eq(businessApplicationModes.applicationId, app.id),
          eq(businessApplicationModes.key, modeKey)
        )
      )
      .limit(1)
  )[0]
  if (!identity)
    return fail({ error: Code.MODE_NOT_FOUND, msg: "Mode not found" })
  const removed = await db
    .delete(businessApplicationVersionModes)
    .where(
      and(
        eq(businessApplicationVersionModes.versionId, draft.id),
        eq(businessApplicationVersionModes.modeId, identity.id)
      )
    )
    .returning()
  if (!removed.length)
    return fail({ error: Code.MODE_NOT_FOUND, msg: "Mode not in this draft" })
  await auditDraft(db, admin, draft.id, { removeMode: modeKey }, ctx)
  return getVersionDetail(db, applicationId, draft.id)
}

/** Resolve the per-version mode row for a draft + stable key. */
async function draftVersionMode(
  db: DB,
  appId: string,
  draftId: string,
  modeKey: string
) {
  const rows = await db
    .select({
      versionMode: businessApplicationVersionModes,
      identity: businessApplicationModes,
    })
    .from(businessApplicationVersionModes)
    .innerJoin(
      businessApplicationModes,
      eq(businessApplicationVersionModes.modeId, businessApplicationModes.id)
    )
    .where(
      and(
        eq(businessApplicationVersionModes.versionId, draftId),
        eq(businessApplicationModes.applicationId, appId),
        eq(businessApplicationModes.key, modeKey)
      )
    )
    .limit(1)
  return rows[0] ?? null
}

export async function upsertDraftSection(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  sectionKey: string,
  input: Omit<BaSectionUpsert, "modeKey" | "key">,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const mode = await draftVersionMode(
    db,
    dc.data.app.id,
    dc.data.draft.id,
    modeKey
  )
  if (!mode) return fail({ error: Code.MODE_NOT_FOUND, msg: "Mode not found" })
  const existing = (
    await db
      .select()
      .from(businessApplicationVersionSections)
      .where(
        and(
          eq(
            businessApplicationVersionSections.versionModeId,
            mode.versionMode.id
          ),
          eq(businessApplicationVersionSections.key, sectionKey)
        )
      )
      .limit(1)
  )[0]
  // Dual-write (#2073), drafts only; see `upsertDraftMode`.
  const label = planCatalogFieldWrite({
    base: input.label.en,
    legacyAr: input.label.ar,
    map: input.labelTranslations,
    existing: existing?.labelTranslations ?? {},
    maxLength: BA_LABEL_MAX_LENGTH,
    field: "label",
  })
  if (!label.ok) return fail({ error: label.error, msg: label.msg })
  if (existing) {
    await db
      .update(businessApplicationVersionSections)
      .set({
        labelEn: label.base,
        labelAr: label.legacyAr,
        labelTranslations: label.translations,
        icon: input.icon,
        sortOrder: input.order,
      })
      .where(eq(businessApplicationVersionSections.id, existing.id))
  } else {
    await db.insert(businessApplicationVersionSections).values({
      versionModeId: mode.versionMode.id,
      key: sectionKey,
      labelEn: label.base,
      labelAr: label.legacyAr,
      labelTranslations: label.translations,
      icon: input.icon,
      sortOrder: input.order,
    })
  }
  await auditDraft(
    db,
    admin,
    dc.data.draft.id,
    { upsertSection: `${modeKey}/${sectionKey}`, ...input },
    ctx
  )
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

export async function removeDraftSection(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  sectionKey: string,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const mode = await draftVersionMode(
    db,
    dc.data.app.id,
    dc.data.draft.id,
    modeKey
  )
  if (!mode) return fail({ error: Code.MODE_NOT_FOUND, msg: "Mode not found" })
  const removed = await db
    .delete(businessApplicationVersionSections)
    .where(
      and(
        eq(
          businessApplicationVersionSections.versionModeId,
          mode.versionMode.id
        ),
        eq(businessApplicationVersionSections.key, sectionKey)
      )
    )
    .returning()
  if (!removed.length)
    return fail({ error: Code.SECTION_NOT_FOUND, msg: "Section not found" })
  await auditDraft(
    db,
    admin,
    dc.data.draft.id,
    { removeSection: `${modeKey}/${sectionKey}` },
    ctx
  )
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

async function draftSection(
  db: DB,
  appId: string,
  draftId: string,
  modeKey: string,
  sectionKey: string
) {
  const mode = await draftVersionMode(db, appId, draftId, modeKey)
  if (!mode) return { mode: null, section: null }
  const section = (
    await db
      .select()
      .from(businessApplicationVersionSections)
      .where(
        and(
          eq(
            businessApplicationVersionSections.versionModeId,
            mode.versionMode.id
          ),
          eq(businessApplicationVersionSections.key, sectionKey)
        )
      )
      .limit(1)
  )[0]
  return { mode, section: section ?? null }
}

export async function assignDraftModule(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  sectionKey: string,
  moduleKey: string,
  order: number,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const { section } = await draftSection(
    db,
    dc.data.app.id,
    dc.data.draft.id,
    modeKey,
    sectionKey
  )
  if (!section)
    return fail({ error: Code.SECTION_NOT_FOUND, msg: "Section not found" })
  if (!APP_MODULE_CATALOG.some((m) => m.key === moduleKey))
    return fail({
      error: Code.UNKNOWN_MODULE_KEY,
      msg: `Unknown catalog module key ${moduleKey}`,
    })
  const allow = await db
    .select()
    .from(businessApplicationVersionModules)
    .where(
      and(
        eq(businessApplicationVersionModules.versionId, dc.data.draft.id),
        eq(businessApplicationVersionModules.moduleKey, moduleKey)
      )
    )
    .limit(1)
  if (!allow.length)
    return fail({
      error: Code.MODULE_NOT_IN_ALLOW_LIST,
      msg: `${moduleKey} is outside the application allow-list`,
    })
  const existing = (
    await db
      .select()
      .from(businessApplicationVersionModuleAssignments)
      .where(
        and(
          eq(
            businessApplicationVersionModuleAssignments.versionSectionId,
            section.id
          ),
          eq(businessApplicationVersionModuleAssignments.moduleKey, moduleKey)
        )
      )
      .limit(1)
  )[0]
  if (existing) {
    await db
      .update(businessApplicationVersionModuleAssignments)
      .set({ sortOrder: order })
      .where(eq(businessApplicationVersionModuleAssignments.id, existing.id))
  } else {
    await db.insert(businessApplicationVersionModuleAssignments).values({
      versionSectionId: section.id,
      moduleKey,
      sortOrder: order,
    })
  }
  await auditDraft(
    db,
    admin,
    dc.data.draft.id,
    { assignModule: `${modeKey}/${sectionKey}/${moduleKey}`, order },
    ctx
  )
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

export async function unassignDraftModule(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  sectionKey: string,
  moduleKey: string,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const { section } = await draftSection(
    db,
    dc.data.app.id,
    dc.data.draft.id,
    modeKey,
    sectionKey
  )
  if (!section)
    return fail({ error: Code.SECTION_NOT_FOUND, msg: "Section not found" })
  const removed = await db
    .delete(businessApplicationVersionModuleAssignments)
    .where(
      and(
        eq(
          businessApplicationVersionModuleAssignments.versionSectionId,
          section.id
        ),
        eq(businessApplicationVersionModuleAssignments.moduleKey, moduleKey)
      )
    )
    .returning()
  if (!removed.length)
    return fail({
      error: Code.ASSIGNMENT_NOT_FOUND,
      msg: "Assignment not found",
    })
  await auditDraft(
    db,
    admin,
    dc.data.draft.id,
    { unassignModule: `${modeKey}/${sectionKey}/${moduleKey}` },
    ctx
  )
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

export async function assignDraftWidget(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  widgetKey: string,
  input: { order: number; size: string },
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const mode = await draftVersionMode(
    db,
    dc.data.app.id,
    dc.data.draft.id,
    modeKey
  )
  if (!mode) return fail({ error: Code.MODE_NOT_FOUND, msg: "Mode not found" })
  const widget = APP_WIDGET_CATALOG.find((w) => w.key === widgetKey)
  if (!widget)
    return fail({
      error: Code.UNKNOWN_WIDGET_KEY,
      msg: `Unknown catalog widget key ${widgetKey}`,
    })
  if (!(widget.sizes as readonly string[]).includes(input.size))
    return fail({
      error: Code.WIDGET_SIZE_UNSUPPORTED,
      msg: `Widget ${widgetKey} supports ${widget.sizes.join(", ")}, not ${input.size}`,
    })
  const existing = (
    await db
      .select()
      .from(businessApplicationVersionWidgetAssignments)
      .where(
        and(
          eq(
            businessApplicationVersionWidgetAssignments.versionModeId,
            mode.versionMode.id
          ),
          eq(businessApplicationVersionWidgetAssignments.widgetKey, widgetKey)
        )
      )
      .limit(1)
  )[0]
  if (existing) {
    await db
      .update(businessApplicationVersionWidgetAssignments)
      .set({ sortOrder: input.order, size: input.size })
      .where(eq(businessApplicationVersionWidgetAssignments.id, existing.id))
  } else {
    await db.insert(businessApplicationVersionWidgetAssignments).values({
      versionModeId: mode.versionMode.id,
      widgetKey,
      size: input.size,
      sortOrder: input.order,
    })
  }
  await auditDraft(
    db,
    admin,
    dc.data.draft.id,
    { assignWidget: `${modeKey}/${widgetKey}`, ...input },
    ctx
  )
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

export async function unassignDraftWidget(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  modeKey: string,
  widgetKey: string,
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const dc = await draftContext(db, applicationId)
  if (!dc.success) return dc
  const mode = await draftVersionMode(
    db,
    dc.data.app.id,
    dc.data.draft.id,
    modeKey
  )
  if (!mode) return fail({ error: Code.MODE_NOT_FOUND, msg: "Mode not found" })
  const removed = await db
    .delete(businessApplicationVersionWidgetAssignments)
    .where(
      and(
        eq(
          businessApplicationVersionWidgetAssignments.versionModeId,
          mode.versionMode.id
        ),
        eq(businessApplicationVersionWidgetAssignments.widgetKey, widgetKey)
      )
    )
    .returning()
  if (!removed.length)
    return fail({
      error: Code.ASSIGNMENT_NOT_FOUND,
      msg: "Assignment not found",
    })
  await auditDraft(
    db,
    admin,
    dc.data.draft.id,
    { unassignWidget: `${modeKey}/${widgetKey}` },
    ctx
  )
  return getVersionDetail(db, applicationId, dc.data.draft.id)
}

/* ---------- validate / publish / retire ---------- */

const toComposition = (detail: BaVersionDetail): BaVersionComposition => ({
  moduleKeys: detail.moduleKeys,
  modes: detail.modes.map((m) => ({
    key: m.key,
    isDefault: m.isDefault,
    retired: m.retired,
    layout: m.layout,
  })),
  sections: detail.sections,
  moduleAssignments: detail.moduleAssignments,
  widgetAssignments: detail.widgetAssignments,
})

export async function validateVersion(
  db: DB,
  applicationId: string,
  versionId: string
): Promise<R<{ problems: BaValidationProblem[] }>> {
  const version = await loadVersion(db, versionId)
  if (!version || version.applicationId !== applicationId)
    return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
  const detail = await loadVersionDetail(db, version)
  return ok({
    data: { problems: validateBaVersionComposition(toComposition(detail)) },
  })
}

/**
 * The current catalog snapshot generation with its entries (SPEC 5.3). The
 * seed writes entries from the code catalog, so each jsonb payload is the
 * serializable catalog entry by construction.
 */
async function loadCurrentCatalogSnapshot(db: DB): Promise<{
  id: string
  modules: AppModuleCatalogEntry[]
  widgets: AppWidgetCatalogEntry[]
} | null> {
  const [snap] = await db
    .select()
    .from(appCatalogSnapshots)
    .where(eq(appCatalogSnapshots.isCurrent, true))
    .limit(1)
  if (!snap) return null
  const [modules, widgets] = await Promise.all([
    db
      .select({
        entry: appCatalogSnapshotModules.entry,
        status: appCatalogSnapshotModules.status,
      })
      .from(appCatalogSnapshotModules)
      .where(eq(appCatalogSnapshotModules.snapshotId, snap.id)),
    db
      .select({
        entry: appCatalogSnapshotWidgets.entry,
        status: appCatalogSnapshotWidgets.status,
      })
      .from(appCatalogSnapshotWidgets)
      .where(eq(appCatalogSnapshotWidgets.snapshotId, snap.id)),
  ])
  // The row is the source of truth for status: a carried-forward key is
  // retired in its row while its payload still says released (SPEC 5.3 rule 6).
  return {
    id: snap.id,
    modules: modules.map((r) =>
      withSnapshotRowStatus(
        r.entry as AppModuleCatalogEntry,
        r.status as AppModuleCatalogEntry["status"]
      )
    ),
    widgets: widgets.map((r) =>
      withSnapshotRowStatus(
        r.entry as AppWidgetCatalogEntry,
        r.status as AppWidgetCatalogEntry["status"]
      )
    ),
  }
}

export async function publishVersion(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  versionId: string,
  input: { reason: string },
  ctx: RequestContext
): Promise<R<{ version: BaVersionDetail }>> {
  const version = await loadVersion(db, versionId)
  if (!version || version.applicationId !== applicationId)
    return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
  if (version.status !== "draft")
    return fail({
      error: Code.VERSION_NOT_DRAFT,
      msg: "Only a draft can be published",
    })
  const detail = await loadVersionDetail(db, version)
  // SPEC 5.3: publish validates against the CURRENT catalog snapshot and pins
  // it on the version. The seed owns snapshot generations; with none there is
  // nothing immutable to pin, so the publish is refused.
  const snapshot = await loadCurrentCatalogSnapshot(db)
  if (!snapshot)
    return fail({
      error: Code.CATALOG_SNAPSHOT_MISSING,
      msg: "No current catalog snapshot exists; run the app catalog seed",
    })
  const problems = validateBaVersionComposition(
    toComposition(detail),
    snapshot.modules,
    snapshot.widgets
  )
  if (problems.length) {
    // Failed publish: no partial configuration; the report stays on the draft.
    await db
      .update(businessApplicationVersions)
      .set({ lastValidationReport: problems })
      .where(eq(businessApplicationVersions.id, versionId))
    return fail({
      error: Code.PUBLISH_VALIDATION_FAILED,
      msg: `Publish validation failed: ${problems
        .map((p) => `${p.path} ${p.problem}`)
        .join("; ")}`,
    })
  }
  const out = await db.transaction(async (tx) => {
    const [highestRow] = await tx
      .select({ value: max(businessApplicationVersions.versionNumber) })
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.applicationId, applicationId))
    const versionNumber = (highestRow?.value ?? 0) + 1
    const [published] = await tx
      .update(businessApplicationVersions)
      .set({
        status: "published",
        versionNumber,
        publishReason: input.reason,
        publishedAt: new Date(),
        publishedBy: admin.id,
        lastValidationReport: null,
        catalogSnapshotId: snapshot.id,
      })
      // Conditional update: a concurrent publish of the same draft loses the
      // race here instead of re-publishing an already-published version.
      .where(
        and(
          eq(businessApplicationVersions.id, versionId),
          eq(businessApplicationVersions.status, "draft")
        )
      )
      .returning()
    if (!published) return null
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_VERSION_PUBLISHED,
      resource: Ctx.resource,
      resourceId: versionId,
      before: { status: "draft" },
      after: {
        status: "published",
        versionNumber,
        reason: input.reason,
        catalogSnapshotId: snapshot.id,
      },
      ipAddress: ctx.ipAddress,
    })
    return published
  })
  if (!out)
    return fail({
      error: Code.VERSION_NOT_DRAFT,
      msg: "Only a draft can be published",
    })
  return ok({ data: { version: await loadVersionDetail(db, out) } })
}

export async function retireVersion(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  versionId: string,
  ctx: RequestContext
): Promise<R<{ version: BaVersionSummary }>> {
  const version = await loadVersion(db, versionId)
  if (!version || version.applicationId !== applicationId)
    return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
  if (version.status !== "published")
    return fail({
      error: Code.VERSION_NOT_PUBLISHED,
      msg: "Only a published version can be retired",
    })
  const out = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(businessApplicationVersions)
      .set({ status: "retired" })
      // Conditional update: a concurrent publish/retire pair cannot both win.
      .where(
        and(
          eq(businessApplicationVersions.id, versionId),
          eq(businessApplicationVersions.status, "published")
        )
      )
      .returning()
    if (!updated) return null
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_VERSION_RETIRED,
      resource: Ctx.resource,
      resourceId: versionId,
      before: { status: "published", versionNumber: version.versionNumber },
      after: { status: "retired" },
      ipAddress: ctx.ipAddress,
    })
    return updated
  })
  if (!out)
    return fail({
      error: Code.VERSION_NOT_PUBLISHED,
      msg: "Only a published version can be retired",
    })
  return ok({ data: { version: toVersionSummary(out) } })
}

/**
 * Copies one version's composition into another version of the same application
 * (SPEC 6.2: changes clone to a new draft; SPEC 6.3: a revert clones the chosen
 * published or retired version, #1976). Mode identities are shared per application, so the copy
 * points at the existing identity rows and never creates new mode keys.
 */
async function copyComposition(
  client: DB,
  applicationId: string,
  targetVersionId: string,
  sourceVersionId: string
) {
  const composition = await loadComposition(client, sourceVersionId)
  if (composition.moduleKeys.length)
    await client.insert(businessApplicationVersionModules).values(
      composition.moduleKeys.map((moduleKey) => ({
        versionId: targetVersionId,
        moduleKey,
      }))
    )
  for (const mode of composition.modes) {
    const identity = (
      await client
        .select()
        .from(businessApplicationModes)
        .where(
          and(
            eq(businessApplicationModes.applicationId, applicationId),
            eq(businessApplicationModes.key, mode.key)
          )
        )
        .limit(1)
    )[0]
    if (!identity) continue
    const [versionMode] = await client
      .insert(businessApplicationVersionModes)
      .values({
        versionId: targetVersionId,
        modeId: identity.id,
        labelEn: mode.label.en,
        labelAr: mode.label.ar,
        labelTranslations: mode.labelTranslations ?? { ar: mode.label.ar },
        icon: mode.icon,
        sortOrder: mode.order,
        layout: mode.layout,
        isDefault: mode.isDefault,
      })
      .returning()
    if (!versionMode) throw new Error("insert returned no row")
    for (const section of composition.sections.filter(
      (s) => s.modeKey === mode.key
    )) {
      const [row] = await client
        .insert(businessApplicationVersionSections)
        .values({
          versionModeId: versionMode.id,
          key: section.key,
          labelEn: section.label.en,
          labelAr: section.label.ar,
          labelTranslations:
            section.labelTranslations ?? { ar: section.label.ar },
          icon: section.icon,
          sortOrder: section.order,
        })
        .returning()
      if (!row) throw new Error("insert returned no row")
      const rows = composition.moduleAssignments.filter(
        (a) => a.modeKey === mode.key && a.sectionKey === section.key
      )
      if (rows.length)
        await client.insert(businessApplicationVersionModuleAssignments).values(
          rows.map((a) => ({
            versionSectionId: row.id,
            moduleKey: a.moduleKey,
            sortOrder: a.order,
          }))
        )
    }
    const widgets = composition.widgetAssignments.filter(
      (w) => w.modeKey === mode.key
    )
    if (widgets.length)
      await client.insert(businessApplicationVersionWidgetAssignments).values(
        widgets.map((w) => ({
          versionModeId: versionMode.id,
          widgetKey: w.widgetKey,
          size: w.size,
          sortOrder: w.order,
        }))
      )
  }
}

/**
 * Revert to an earlier published version (SPEC 6.3, word for word): the chosen published
 * version is cloned into a new draft, and that draft is published as the next version
 * number through the ordinary publish path. Published history is never mutated or
 * renumbered, and the admin sees the restored composition as a draft before it becomes
 * a version, so a revert cannot publish something nobody looked at.
 */
export async function revertVersion(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  versionId: string,
  input: { reason: string },
  ctx: RequestContext
): Promise<R<{ version: BaVersionSummary }>> {
  const version = await loadVersion(db, versionId)
  if (!version || version.applicationId !== applicationId)
    return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
  // #1976: a retired version is still immutable published history, so it can be
  // cloned back into a draft; only a draft source is refused. The source row
  // itself is never mutated or un-retired.
  if (version.status === "draft")
    return fail({
      error: Code.REVERT_SOURCE_NOT_PUBLISHED,
      msg: "Only a published or retired version can be reverted to",
    })
  // The editor works on the single draft and clones from the newest published version,
  // so a revert with a draft already open would leave two compositions competing for
  // the next version number.
  if (await loadDraft(db, applicationId))
    return fail({
      error: Code.DRAFT_EXISTS,
      msg: "A draft already exists; publish or edit it before reverting",
    })
  const out = await db.transaction(async (tx) => {
    const [draft] = await tx
      .insert(businessApplicationVersions)
      .values({ applicationId, status: "draft" })
      .returning()
    if (!draft) throw new Error("insert returned no row")
    await copyComposition(
      tx as unknown as DB,
      applicationId,
      draft.id,
      version.id
    )
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_VERSION_REVERTED,
      resource: Ctx.resource,
      resourceId: draft.id,
      before: {
        sourceVersionId: version.id,
        sourceVersionNumber: version.versionNumber,
      },
      after: { status: "draft", reason: input.reason },
      ipAddress: ctx.ipAddress,
    })
    return draft
  })
  return ok({ data: { version: toVersionSummary(out) } })
}

/** The code-owned catalog the editor composes (SPEC 4.1: only these keys select). */
export async function getEditorCatalog() {
  return ok({
    data: {
      modules: [...APP_MODULE_CATALOG],
      widgets: [...APP_WIDGET_CATALOG],
    },
  })
}
