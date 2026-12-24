import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { and, asc, eq } from "@avuny/db"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
} from "@avuny/contracts/app-catalog"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appCatalogSnapshotWidgets,
  platformAuditEvents,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersions,
  platformAdmins,
  type PlatformAdmin,
} from "@avuny/db"
import type { BaValidationProblem } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import {
  createApplication,
  publishVersion,
  retireVersion,
  upsertDraftMode,
  upsertDraftSection,
} from "./platform-business-application.service.js"

/**
 * Issue #733 step 3: the version state machine end to end. A happy publish
 * assigns immutable numbers 1 then 2, a failed publish leaves the draft a
 * draft with its validation report, and a published version refuses further
 * edits (re-publish returns VERSION_NOT_DRAFT, retiring a draft returns
 * VERSION_NOT_PUBLISHED).
 */
const ctx = { ipAddress: "127.0.0.1" } as never

// Application keys are globally unique and the BA tables are not reset between
// files, so every run uses its own key suffix.
const run = Date.now().toString(36)

/** Seeds a fresh CURRENT catalog snapshot generation (SPEC 5.3) from code. */
const seedCurrentSnapshot = async () => {
  await db
    .update(appCatalogSnapshots)
    .set({ isCurrent: false })
    .where(eq(appCatalogSnapshots.isCurrent, true))
  const [snap] = await db
    .insert(appCatalogSnapshots)
    .values({
      version: `ba-int-${run}-${Math.random().toString(36).slice(2)}`,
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

const makeAdmin = async () => {
  const [admin] = await db
    .insert(platformAdmins)
    .values({
      email: `ba-${Date.now()}@avuny.dev`,
      name: "BA Admin",
      passwordHash: "x",
      status: "invited",
    })
    .returning()
  return admin!
}

const makeApp = async (admin: PlatformAdmin, key: string) => {
  const created = await createApplication(
    db,
    admin,
    {
      key,
      label: { en: "Ledger", ar: "دفتر الأستاذ" },
      description: { en: "Ledger application", ar: "تطبيق دفتر الأستاذ" },
      icon: "app-ledger",
    },
    ctx
  )
  if (!created.success) throw new Error("createApplication failed")
  return created.data
}

const addDefaultMode = async (admin: PlatformAdmin, applicationId: string) => {
  const r = await upsertDraftMode(
    db,
    admin,
    applicationId,
    "main",
    {
      label: { en: "Main", ar: "رئيسي" },
      icon: "mode-main",
      order: 0,
      layout: "standard",
      isDefault: true,
    },
    ctx
  )
  if (!r.success) throw new Error("upsertDraftMode failed")
  return r.data.version
}

const versionsOf = (applicationId: string) =>
  db
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.applicationId, applicationId))
    .orderBy(asc(businessApplicationVersions.createdAt))

describe("business application version state machine (integration)", () => {
  let previousCurrent: string | undefined
  beforeEach(async () => {
    await resetPlatformTables(db)
    previousCurrent ??= (
      await db
        .select()
        .from(appCatalogSnapshots)
        .where(eq(appCatalogSnapshots.isCurrent, true))
    )[0]?.id
    await seedCurrentSnapshot()
  })

  afterAll(async () => {
    // Hand the current pointer back to the generation that was current before.
    await db
      .update(appCatalogSnapshots)
      .set({ isCurrent: false })
      .where(eq(appCatalogSnapshots.isCurrent, true))
    if (previousCurrent)
      await db
        .update(appCatalogSnapshots)
        .set({ isCurrent: true })
        .where(eq(appCatalogSnapshots.id, previousCurrent))
  })

  it("a happy publish assigns version 1 and the second publish assigns 2", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-one-${run}`)

    await addDefaultMode(admin, application.id)
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!

    const first = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "initial publish" },
      ctx
    )
    expect(first.success).toBe(true)
    if (!first.success) return
    expect(first.data.version.status).toBe("published")
    expect(first.data.version.versionNumber).toBe(1)

    // Editing again opens a fresh draft cloned from the published version.
    await addDefaultMode(admin, application.id)
    const secondDraft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!
    expect(secondDraft.id).not.toBe(draft.id)

    const second = await publishVersion(
      db,
      admin,
      application.id,
      secondDraft.id,
      { reason: "second publish" },
      ctx
    )
    expect(second.success).toBe(true)
    if (!second.success) return
    expect(second.data.version.versionNumber).toBe(2)

    // The published version 1 is untouched.
    const all = await versionsOf(application.id)
    const published = all.filter((v) => v.status === "published")
    expect(published.map((v) => v.versionNumber)).toEqual([1, 2])
  })

  it("a failed publish leaves the draft a draft with its validation report", async () => {
    const admin = await makeAdmin()
    const { application, draft } = await makeApp(admin, `ledger-two-${run}`)

    // No modes at all: the validator must refuse the publish.
    const result = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "should fail" },
      ctx
    )
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error).toBe("PUBLISH_VALIDATION_FAILED")

    const [row] = await versionsOf(application.id)
    expect(row!.id).toBe(draft.id)
    expect(row!.status).toBe("draft")
    expect(row!.versionNumber).toBeNull()
    const report = row!.lastValidationReport as BaValidationProblem[]
    expect(Array.isArray(report)).toBe(true)
    expect(report.some((p) => p.path === "modes")).toBe(true)
  })

  it("refuses to re-publish a published version or retire a draft", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-three-${run}`)
    await addDefaultMode(admin, application.id)
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!

    const published = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "initial publish" },
      ctx
    )
    expect(published.success).toBe(true)

    // A published version is immutable: the conditional update refuses the
    // second publish of the same version id.
    const again = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "re-publish" },
      ctx
    )
    expect(again.success).toBe(false)
    if (!again.success) expect(again.error).toBe("VERSION_NOT_DRAFT")

    // Retiring a draft (the fresh one ensureDraft created above is absent
    // here: nothing edited since publish, so the only version is published).
    const retired = await retireVersion(
      db,
      admin,
      application.id,
      draft.id,
      ctx
    )
    expect(retired.success).toBe(true)

    // After retiring, no published version remains; retiring again is refused.
    const retireAgain = await retireVersion(
      db,
      admin,
      application.id,
      draft.id,
      ctx
    )
    expect(retireAgain.success).toBe(false)
    if (!retireAgain.success)
      expect(retireAgain.error).toBe("VERSION_NOT_PUBLISHED")
  })
  it("publish pins the current snapshot id on the version and in the audit row", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-pin-${run}`)
    await addDefaultMode(admin, application.id)
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!
    const [current] = await db
      .select()
      .from(appCatalogSnapshots)
      .where(eq(appCatalogSnapshots.isCurrent, true))

    const published = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "pin" },
      ctx
    )
    expect(published.success).toBe(true)
    if (!published.success) return
    expect(published.data.version.catalogSnapshotId).toBe(current!.id)

    const [row] = await db
      .select()
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.id, draft.id))
    expect(row!.catalogSnapshotId).toBe(current!.id)

    const [audit] = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(platformAuditEvents.resourceId, draft.id),
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.BA_VERSION_PUBLISHED as never
          )
        )
      )
    expect(audit!.after?.catalogSnapshotId).toBe(current!.id)
  })

  it("refuses to publish with 409 CATALOG_SNAPSHOT_MISSING when no snapshot is current", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-nosnap-${run}`)
    await addDefaultMode(admin, application.id)
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!
    await db
      .update(appCatalogSnapshots)
      .set({ isCurrent: false })
      .where(eq(appCatalogSnapshots.isCurrent, true))

    const result = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "no snapshot" },
      ctx
    )
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe("CATALOG_SNAPSHOT_MISSING")
    const [row] = await versionsOf(application.id)
    expect(row!.status).toBe("draft")
  })

  it("dual-writes draft mode/section label maps and refuses disagreement (#2073)", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-dualwrite-${run}`)
    const mode = await upsertDraftMode(
      db,
      admin,
      application.id,
      "main",
      {
        label: { en: "Main", ar: "رئيسي" },
        labelTranslations: { ar: "رئيسي" },
        icon: "mode-main",
        order: 0,
        layout: "standard",
        isDefault: true,
      },
      ctx
    )
    expect(mode.success).toBe(true)
    if (!mode.success) return
    expect(mode.data.version.modes[0]?.labelTranslations).toEqual({
      ar: "رئيسي",
    })
    const section = await upsertDraftSection(
      db,
      admin,
      application.id,
      "main",
      "core",
      {
        label: { en: "Core", ar: "الأساسي" },
        labelTranslations: { ar: "الأساسي" },
        icon: "section-core",
        order: 0,
      },
      ctx
    )
    expect(section.success).toBe(true)
    if (!section.success) return
    expect(section.data.version.sections[0]?.labelTranslations).toEqual({
      ar: "الأساسي",
    })
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!
    const [modeRow] = await db
      .select()
      .from(businessApplicationVersionModes)
      .where(eq(businessApplicationVersionModes.versionId, draft.id))
    expect(modeRow!.labelEn).toBe("Main")
    expect(modeRow!.labelAr).toBe("رئيسي")
    expect(modeRow!.labelTranslations).toEqual({ ar: "رئيسي" })
    const [sectionRow] = await db
      .select()
      .from(businessApplicationVersionSections)
      .where(
        eq(businessApplicationVersionSections.versionModeId, modeRow!.id)
      )
    expect(sectionRow!.labelTranslations).toEqual({ ar: "الأساسي" })

    // A map that disagrees with the legacy label is refused, nothing written.
    const refused = await upsertDraftMode(
      db,
      admin,
      application.id,
      "main",
      {
        label: { en: "Main", ar: "رئيسي" },
        labelTranslations: { ar: "مختلف" },
        icon: "mode-main",
        order: 0,
        layout: "standard",
        isDefault: true,
      },
      ctx
    )
    expect(refused.success).toBe(false)
    const [afterRefusal] = await db
      .select()
      .from(businessApplicationVersionModes)
      .where(eq(businessApplicationVersionModes.versionId, draft.id))
    expect(afterRefusal!.labelTranslations).toEqual({ ar: "رئيسي" })

    // A legacy-only rename preserves the stored map alongside the new ar.
    const renamed = await upsertDraftSection(
      db,
      admin,
      application.id,
      "main",
      "core",
      {
        label: { en: "Core", ar: "الجوهر" },
        icon: "section-core",
        order: 0,
      },
      ctx
    )
    expect(renamed.success).toBe(true)
    const [renamedRow] = await db
      .select()
      .from(businessApplicationVersionSections)
      .where(
        eq(businessApplicationVersionSections.versionModeId, modeRow!.id)
      )
    expect(renamedRow!.labelAr).toBe("الجوهر")
    expect(renamedRow!.labelTranslations).toEqual({ ar: "الجوهر" })
  })
})
