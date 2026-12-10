import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "@avuny/db"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
} from "@avuny/contracts/app-catalog"
import {
  BA_GENERAL_BUSINESS_KEY,
  PLATFORM_AUDIT_ACTIONS,
  deriveGeneralBusinessComposition,
  resolveBaMode,
} from "@avuny/contracts/platform-admin"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appCatalogSnapshotWidgets,
  businessApplicationVersionModules,
  businessApplicationVersions,
  businessApplications,
  currencies,
  organizationBusinessApplications,
  organizations,
  platformAdmins,
  platformAuditEvents,
  timezones,
  type PlatformAdmin,
} from "@avuny/db"
import { db } from "../../db.js"
import {
  assignDraftModule,
  createApplication,
  publishVersion,
  setDraftModules,
  upsertDraftMode,
  upsertDraftSection,
} from "./platform-business-application.service.js"
import {
  backfillGeneralBusiness,
  rollbackGeneralBusinessBackfill,
} from "./organization-backfill.service.js"

/**
 * Issue #734, the P3 gap recorded in TEST-PLAN.md: the backfill was only ever tested against a
 * fixture application built row by row. This file runs it against General Business composed the way
 * the editor composes one and published through the ordinary publish path, with the composition the
 * tenant seed writes (`deriveGeneralBusinessComposition`, shared from contracts for exactly this).
 *
 * Every call is scoped to this file's own organizations. Nothing here is a production run: the entry
 * point still needs the owner's go (BA-OPEN-4).
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)
const composition = deriveGeneralBusinessComposition()

let admin: PlatformAdmin
let appId = ""
let v1Id = ""
let v1Number: number | null = null
/** Three organizations with no assignment, one that already has one. */
let empty: string[] = []
let assignedAlready = ""
let backfilledIds: string[] = []

const rowsFor = (orgIds: string[]) =>
  db
    .select()
    .from(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, orgIds))

const seedCurrentSnapshot = async () => {
  await db
    .update(appCatalogSnapshots)
    .set({ isCurrent: false })
    .where(eq(appCatalogSnapshots.isCurrent, true))
  const [snap] = await db
    .insert(appCatalogSnapshots)
    .values({
      version: `ba-backfill-${tag}-${Math.random().toString(36).slice(2)}`,
      moduleCount: APP_MODULE_CATALOG.length,
      widgetCount: APP_WIDGET_CATALOG.length,
      isCurrent: true,
    })
    .returning()
  await db.insert(appCatalogSnapshotModules).values(
    APP_MODULE_CATALOG.map((m) => ({
      snapshotId: snap!.id,
      key: m.key,
      status: m.status === "retired" ? "retired" : "released",
      entry: m,
    }))
  )
  await db.insert(appCatalogSnapshotWidgets).values(
    APP_WIDGET_CATALOG.map((w) => ({
      snapshotId: snap!.id,
      key: w.key,
      status: w.status === "retired" ? "retired" : "released",
      entry: w,
    }))
  )
  return snap!
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()

  const made = await db
    .insert(organizations)
    .values(
      ["a", "b", "c", "d"].map((s) => ({
        code: `bfgb${s}${tag}`,
        name: `Backfill General Business ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  empty = made.slice(0, 3).map((m) => m.id)
  assignedAlready = made[3]!.id

  await seedCurrentSnapshot()

  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `ba-backfill-${tag}@avuny.dev`,
      name: "BA Backfill Admin",
      passwordHash: "x",
      status: "invited",
    })
    .returning()
  admin = a!

  // This file owns the default key: a previous run's application would collide with it.
  const existing = await db
    .select()
    .from(businessApplications)
    .where(eq(businessApplications.key, BA_GENERAL_BUSINESS_KEY))
  for (const app of existing) {
    await db
      .delete(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.applicationId, app.id))
    await db.delete(businessApplications).where(eq(businessApplications.id, app.id))
  }

  const created = await createApplication(
    db,
    admin,
    {
      key: BA_GENERAL_BUSINESS_KEY,
      label: { en: "General Business", ar: "الأعمال العامة" },
      description: { en: "The default composition", ar: "التركيب الافتراضي" },
      icon: "app-ledger",
    },
    ctx
  )
  if (!created.success) throw new Error(`createApplication: ${created.error}`)
  appId = created.data.application.id

  // The version's allow-list first: a module can only be assigned to a section if the version lists it.
  const allowed = [
    ...new Set(composition.flatMap((m) => m.sections.flatMap((s) => [...s.moduleKeys]))),
  ]
  const allowedDone = await setDraftModules(db, admin, appId, allowed, ctx)
  if (!allowedDone.success) throw new Error(`allow-list: ${allowedDone.error}`)

  // Compose it exactly as the seed derives it, through the editor's own operations.
  for (const mode of composition) {
    const modeDone = await upsertDraftMode(
      db,
      admin,
      appId,
      mode.key,
      {
        label: { en: mode.labelEn, ar: mode.labelAr },
        icon: mode.icon,
        order: mode.sortOrder,
        layout: mode.layout,
        isDefault: mode.isDefault,
      },
      ctx
    )
    if (!modeDone.success) throw new Error(`mode ${mode.key}: ${modeDone.error}`)
    for (const section of mode.sections) {
      const sectionDone = await upsertDraftSection(
        db,
        admin,
        appId,
        mode.key,
        section.key,
        {
          label: { en: section.labelEn, ar: section.labelAr },
          icon: section.icon,
          order: section.sortOrder - 1,
        },
        ctx
      )
      if (!sectionDone.success)
        throw new Error(`section ${section.key}: ${sectionDone.error}`)
      let order = 0
      for (const moduleKey of section.moduleKeys) {
        const moduleDone = await assignDraftModule(
          db,
          admin,
          appId,
          mode.key,
          section.key,
          moduleKey,
          order,
          ctx
        )
        if (!moduleDone.success)
          throw new Error(`module ${moduleKey}: ${moduleDone.error}`)
        order += 1
      }
    }
  }

  const [draft] = await db
    .select()
    .from(businessApplicationVersions)
    .where(
      and(
        eq(businessApplicationVersions.applicationId, appId),
        eq(businessApplicationVersions.status, "draft")
      )
    )
  if (!draft) throw new Error("no draft after composing")
  const published = await publishVersion(
    db,
    admin,
    appId,
    draft.id,
    { reason: "General Business version 1" },
    ctx
  )
  if (!published.success) throw new Error(`publish: ${published.error}`)
  v1Id = published.data.version.id
  v1Number = published.data.version.versionNumber

  // The fourth organization already has an assignment: the backfill must skip it, and rollback
  // must leave it alone.
  await db.insert(organizationBusinessApplications).values({
    organizationId: assignedAlready,
    applicationId: appId,
    pinnedVersionId: v1Id,
    status: "active",
    isPrimary: true,
    source: "admin",
    assignedBy: admin.id,
  })
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, [...empty, assignedAlready]))
})

describe("General Business backfill against the composed application (integration)", () => {
  it("published the composition the seed derives, module for module", async () => {
    expect(v1Number).toBe(1)
    const stored = (
      await db
        .select()
        .from(businessApplicationVersionModules)
        .where(eq(businessApplicationVersionModules.versionId, v1Id))
    )
      .map((r) => r.moduleKey)
      .sort()
    const derived = composition
      .flatMap((m) => m.sections.flatMap((s) => [...s.moduleKeys]))
      .sort()
    expect(stored).toEqual(derived)
  })

  it("reports the organizations a dry run would pin, and writes nothing", async () => {
    const report = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: true, organizationIds: [...empty, assignedAlready] },
      ctx
    )
    if (!report.success) throw new Error(`dry run: ${report.error}`)
    expect(report.data.versionId).toBe(v1Id)
    expect(report.data.versionNumber).toBe(1)
    expect([...report.data.eligibleOrganizationIds].sort()).toEqual([...empty].sort())
    expect(report.data.assigned).toBe(0)
    expect(report.data.skippedWithAssignments).toBe(1)
    expect(await rowsFor(empty)).toEqual([])
  })

  it("pins the published version as primary for every organization with no assignment", async () => {
    const report = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: false, organizationIds: [...empty, assignedAlready] },
      ctx
    )
    if (!report.success) throw new Error(`backfill: ${report.error}`)
    expect(report.data.assigned).toBe(3)

    const rows = await rowsFor(empty)
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      expect(row.applicationId).toBe(appId)
      expect(row.pinnedVersionId).toBe(v1Id)
      expect(row.isPrimary).toBe(true)
      expect(row.status).toBe("active")
      expect(row.source).toBe("backfill")
    }
    backfilledIds = rows.map((r) => r.id)

    // The organization that already had an assignment was not touched.
    const kept = await rowsFor([assignedAlready])
    expect(kept).toHaveLength(1)
    expect(kept[0]?.source).toBe("admin")

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(platformAuditEvents.action, PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_BACKFILLED),
          inArray(platformAuditEvents.resourceId, backfilledIds)
        )
      )
    expect(audits).toHaveLength(3)
  })

  it("changes nothing when it runs again", async () => {
    const before = await rowsFor(empty)
    const again = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: false, organizationIds: [...empty, assignedAlready] },
      ctx
    )
    if (!again.success) throw new Error(`second run: ${again.error}`)
    expect(again.data.assigned).toBe(0)
    expect(again.data.eligibleOrganizationIds).toEqual([])
    const after = await rowsFor(empty)
    expect(after.map((r) => r.id).sort()).toEqual(before.map((r) => r.id).sort())
  })

  it("resolves the primary's default mode as the fallback", async () => {
    const resolved = resolveBaMode(
      [
        {
          applicationKey: BA_GENERAL_BUSINESS_KEY,
          isPrimary: true,
          modes: composition.map((mode) => ({
            key: mode.key,
            isDefault: mode.isDefault,
            sortOrder: mode.sortOrder,
            authorizedDestinations: 3,
          })),
        },
      ],
      // A stored preference for a mode that no longer exists.
      { applicationKey: BA_GENERAL_BUSINESS_KEY, modeKey: "retired-mode" }
    )
    expect(resolved).toEqual({
      kind: "primary-fallback",
      applicationKey: BA_GENERAL_BUSINESS_KEY,
      modeKey: composition[0]!.key,
    })
  })

  it("rolls back only the rows it wrote, and only while they are untouched", async () => {
    const dry = await rollbackGeneralBusinessBackfill(
      db,
      admin,
      { dryRun: true, organizationIds: [...empty, assignedAlready] },
      ctx
    )
    if (!dry.success) throw new Error(`rollback dry run: ${dry.error}`)
    expect(await rowsFor(empty)).toHaveLength(3)

    const done = await rollbackGeneralBusinessBackfill(
      db,
      admin,
      { dryRun: false, organizationIds: [...empty, assignedAlready] },
      ctx
    )
    if (!done.success) throw new Error(`rollback: ${done.error}`)
    expect(await rowsFor(empty)).toEqual([])
    const kept = await rowsFor([assignedAlready])
    expect(kept).toHaveLength(1)
    expect(kept[0]?.source).toBe("admin")
  })
})
