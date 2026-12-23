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
  businessApplicationVersionModules,
  businessApplicationVersions,
  platformAdmins,
  platformAuditEvents,
  type PlatformAdmin,
} from "@avuny/db"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import {
  assignDraftModule,
  assignDraftWidget,
  createApplication,
  getVersionDetail,
  publishVersion,
  retireVersion,
  revertVersion,
  setDraftModules,
  upsertDraftMode,
  upsertDraftSection,
} from "./platform-business-application.service.js"

/**
 * Issue #733, the revert gap recorded in PROGRESS.md (Verification log, P2 row):
 * rolling back to an older published version clones that version into a new draft
 * and publishes it as the next number (SPEC 6.3). Published history is never
 * mutated or renumbered.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const run = Date.now().toString(36)

const seedCurrentSnapshot = async () => {
  await db
    .update(appCatalogSnapshots)
    .set({ isCurrent: false })
    .where(eq(appCatalogSnapshots.isCurrent, true))
  const [snap] = await db
    .insert(appCatalogSnapshots)
    .values({
      version: `ba-revert-${run}-${Math.random().toString(36).slice(2)}`,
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
      email: `ba-revert-${Date.now()}@avuny.dev`,
      name: "BA Revert Admin",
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
      label: { en: "Revert App", ar: "تطبيق" },
      description: { en: "Revert application", ar: "تطبيق" },
      icon: "app-ledger",
    },
    ctx
  )
  if (!created.success) throw new Error("createApplication failed")
  return created.data
}

const addMode = async (
  admin: PlatformAdmin,
  applicationId: string,
  en: string
) => {
  const r = await upsertDraftMode(
    db,
    admin,
    applicationId,
    "main",
    {
      label: { en, ar: "رئيسي" },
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

const publishedVersions = (applicationId: string) =>
  db
    .select()
    .from(businessApplicationVersions)
    .where(
      and(
        eq(businessApplicationVersions.applicationId, applicationId),
        eq(businessApplicationVersions.status, "published")
      )
    )
    .orderBy(asc(businessApplicationVersions.versionNumber))

const moduleKeysOf = async (versionId: string) =>
  (
    await db
      .select()
      .from(businessApplicationVersionModules)
      .where(eq(businessApplicationVersionModules.versionId, versionId))
  )
    .map((r) => r.moduleKey)
    .sort()

/** Full composition of a version, normalised for equality across versions. */
const compositionOf = async (applicationId: string, versionId: string) => {
  const detail = await getVersionDetail(db, applicationId, versionId)
  if (!detail.success) throw new Error("getVersionDetail failed")
  const v = detail.data.version
  return {
    moduleKeys: [...v.moduleKeys].sort(),
    modes: v.modes,
    sections: v.sections,
    moduleAssignments: v.moduleAssignments,
    widgetAssignments: v.widgetAssignments,
  }
}

describe("business application version revert (integration)", () => {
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

  it("clones the chosen published version into a draft, then publishes it as the next number", async () => {
    const admin = await makeAdmin()
    const app = await makeApp(admin, `revert-app-${run}`)

    // v1: one mode.
    const draft1 = await addMode(admin, app.application.id, "Main")
    const v1 = await publishVersion(
      db,
      admin,
      app.application.id,
      draft1.id,
      { reason: "v1" },
      ctx
    )
    if (!v1.success) throw new Error("publish v1 failed")
    expect(v1.data.version.versionNumber).toBe(1)

    // v2: the editor clones v1 into a draft, the label changes, it is published.
    const draft2 = await addMode(admin, app.application.id, "Main renamed")
    const v2 = await publishVersion(
      db,
      admin,
      app.application.id,
      draft2.id,
      { reason: "v2" },
      ctx
    )
    if (!v2.success) throw new Error("publish v2 failed")
    expect(v2.data.version.versionNumber).toBe(2)

    // Revert to v1 (SPEC 6.3): a DRAFT carrying v1's composition, nothing published yet.
    const reverted = await revertVersion(
      db,
      admin,
      app.application.id,
      v1.data.version.id,
      { reason: "back to v1" },
      ctx
    )
    if (!reverted.success) throw new Error(`revert failed: ${reverted.msg}`)
    expect(reverted.data.version.status).toBe("draft")
    expect(reverted.data.version.versionNumber).toBeNull()
    // History is untouched: still exactly v1 and v2, unedited.
    const afterRevert = await publishedVersions(app.application.id)
    expect(afterRevert.map((v) => v.versionNumber)).toEqual([1, 2])
    expect(afterRevert[0]?.id).toBe(v1.data.version.id)
    expect(afterRevert[1]?.id).toBe(v2.data.version.id)
    // The draft carries v1's composition, not v2's.
    expect(await moduleKeysOf(reverted.data.version.id)).toEqual(
      await moduleKeysOf(v1.data.version.id)
    )
    // The audit names the revert and the version it came from. Audit rows are
    // append-only and accumulate across the run, so scope by resource id.
    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.BA_VERSION_REVERTED
          ),
          eq(platformAuditEvents.resourceId, reverted.data.version.id)
        )
      )
    expect(audits).toHaveLength(1)
    expect(audits[0]?.resourceId).toBe(reverted.data.version.id)

    // Publishing that draft is the ordinary publish path: next number, v1's composition.
    const published = await publishVersion(
      db,
      admin,
      app.application.id,
      reverted.data.version.id,
      { reason: "back to v1" },
      ctx
    )
    if (!published.success)
      throw new Error(`publish after revert failed: ${published.msg}`)
    expect(published.data.version.versionNumber).toBe(3)
    expect(published.data.version.status).toBe("published")
    expect(published.data.version.modes[0]?.label.en).toBe("Main")
    expect(
      (await publishedVersions(app.application.id)).map((v) => v.versionNumber)
    ).toEqual([1, 2, 3])
  })

  /**
   * Issue #624 criterion 7, shell leg only (POS-GRADUATION.md §B/§E): the
   * mode-config revert restores a pre-POS composition exactly. The pos-layout
   * mode carries no catalog assignments — before graduation the catalog has
   * no POS entry, and the publish layout guard (#1890) refuses standard
   * entries in a pos mode — so an actual POS-assignment revert is only
   * provable after graduation. The durable-transaction leg of criterion 7
   * is the POS half's; this fixture seeds no tenant tables and the revert
   * write set is Business Application tables only by construction.
   */
  it("reverts away from a pos-layout mode, restoring the full pre-POS composition", async () => {
    const admin = await makeAdmin()
    const app = await makeApp(admin, `revert-pos-${run}`)
    const applicationId = app.application.id
    const module = APP_MODULE_CATALOG.find((m) => m.status !== "retired")
    const widget = APP_WIDGET_CATALOG.find((w) => w.status !== "retired")
    if (!module || !widget) throw new Error("catalog fixture missing")

    // v1: standard-only composition — default mode, section, assignment, widget.
    await addMode(admin, applicationId, "Main")
    const allowed = await setDraftModules(
      db,
      admin,
      applicationId,
      [module.key],
      ctx
    )
    if (!allowed.success) throw new Error("setDraftModules failed")
    const section = await upsertDraftSection(
      db,
      admin,
      applicationId,
      "main",
      "sell",
      {
        label: { en: "Sell", ar: "بيع" },
        icon: "section-sell",
        order: 0,
      },
      ctx
    )
    if (!section.success) throw new Error("upsertDraftSection failed")
    const assigned = await assignDraftModule(
      db,
      admin,
      applicationId,
      "main",
      "sell",
      module.key,
      0,
      ctx
    )
    if (!assigned.success) throw new Error("assignDraftModule failed")
    const widgetAssigned = await assignDraftWidget(
      db,
      admin,
      applicationId,
      "main",
      widget.key,
      { order: 0, size: widget.sizes[0]! },
      ctx
    )
    if (!widgetAssigned.success) throw new Error("assignDraftWidget failed")
    const v1 = await publishVersion(
      db,
      admin,
      applicationId,
      widgetAssigned.data.version.id,
      { reason: "v1 pre-POS" },
      ctx
    )
    if (!v1.success) throw new Error(`publish v1 failed: ${v1.msg}`)
    expect(v1.data.version.versionNumber).toBe(1)
    const v1Composition = await compositionOf(applicationId, v1.data.version.id)
    expect(v1Composition.modes).toHaveLength(1)
    expect(v1Composition.modes[0]?.layout).toBe("standard")

    // v2: the cloned draft gains a pos-layout mode (no assignments, not the
    // fallback) and is published. The standard mode is renamed so equality
    // with v1 cannot pass by accident.
    await addMode(admin, applicationId, "Main renamed")
    const posMode = await upsertDraftMode(
      db,
      admin,
      applicationId,
      "pos",
      {
        label: { en: "Point of sale", ar: "نقطة البيع" },
        icon: "shopping-cart",
        order: 1,
        layout: "pos",
        isDefault: false,
      },
      ctx
    )
    if (!posMode.success) throw new Error("upsertDraftMode pos failed")
    const v2 = await publishVersion(
      db,
      admin,
      applicationId,
      posMode.data.version.id,
      { reason: "v2 pos-layout mode" },
      ctx
    )
    if (!v2.success) throw new Error(`publish v2 failed: ${v2.msg}`)
    expect(v2.data.version.versionNumber).toBe(2)
    const v2Composition = await compositionOf(applicationId, v2.data.version.id)
    expect(
      v2Composition.modes.map((m) => [m.key, m.layout, m.isDefault])
    ).toEqual([
      ["main", "standard", true],
      ["pos", "pos", false],
    ])

    // Revert to v1, then publish through the ordinary path as v3.
    const reverted = await revertVersion(
      db,
      admin,
      applicationId,
      v1.data.version.id,
      { reason: "back to pre-POS" },
      ctx
    )
    if (!reverted.success) throw new Error(`revert failed: ${reverted.msg}`)
    expect(reverted.data.version.status).toBe("draft")
    expect(
      await compositionOf(applicationId, reverted.data.version.id)
    ).toEqual(v1Composition)
    const v3 = await publishVersion(
      db,
      admin,
      applicationId,
      reverted.data.version.id,
      { reason: "back to pre-POS" },
      ctx
    )
    if (!v3.success) throw new Error(`publish v3 failed: ${v3.msg}`)
    expect(v3.data.version.versionNumber).toBe(3)

    // Full composition equality with v1 — modes incl. layout, sections,
    // assignments, widgets — and no pos-layout mode survives the revert.
    const v3Composition = await compositionOf(applicationId, v3.data.version.id)
    expect(v3Composition).toEqual(v1Composition)
    expect(v3Composition.modes.some((m) => m.layout === "pos")).toBe(false)

    // History untouched: v2 still published with its exact composition.
    expect(
      (await publishedVersions(applicationId)).map((v) => v.versionNumber)
    ).toEqual([1, 2, 3])
    expect(await compositionOf(applicationId, v2.data.version.id)).toEqual(
      v2Composition
    )
    // Audit rows are append-only and accumulate across the run (the earlier
    // revert case in this file already wrote one), so scope by resource id:
    // exactly one revert audit for this revert, not one in the whole table.
    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.BA_VERSION_REVERTED
          ),
          eq(platformAuditEvents.resourceId, reverted.data.version.id)
        )
      )
    expect(audits).toHaveLength(1)
    expect(audits[0]?.resourceId).toBe(reverted.data.version.id)
  })

  it("refuses a draft source (#1976 criterion 2)", async () => {
    const admin = await makeAdmin()
    const app = await makeApp(admin, `revert-draft-${run}`)
    const draft = await addMode(admin, app.application.id, "Main")

    const result = await revertVersion(
      db,
      admin,
      app.application.id,
      draft.id,
      { reason: "no" },
      ctx
    )
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error).toBe("REVERT_SOURCE_NOT_PUBLISHED")
  })

  it("refuses to revert while a draft is open", async () => {
    const admin = await makeAdmin()
    const app = await makeApp(admin, `revert-open-${run}`)
    const draft1 = await addMode(admin, app.application.id, "Main")
    const v1 = await publishVersion(
      db,
      admin,
      app.application.id,
      draft1.id,
      { reason: "v1" },
      ctx
    )
    if (!v1.success) throw new Error("publish v1 failed")
    // Opening the editor clones v1 into a new draft.
    await addMode(admin, app.application.id, "Main again")

    const result = await revertVersion(
      db,
      admin,
      app.application.id,
      v1.data.version.id,
      { reason: "back" },
      ctx
    )
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error).toBe("DRAFT_EXISTS")
  })
  it("clones a retired version back into a draft without mutating history (#1976)", async () => {
    const admin = await makeAdmin()
    const app = await makeApp(admin, `revert-retired-${run}`)
    const draft1 = await addMode(admin, app.application.id, "Main")
    const v1 = await publishVersion(
      db,
      admin,
      app.application.id,
      draft1.id,
      { reason: "v1" },
      ctx
    )
    if (!v1.success) throw new Error("publish v1 failed")
    const draft2 = await addMode(admin, app.application.id, "Main renamed")
    const v2 = await publishVersion(
      db,
      admin,
      app.application.id,
      draft2.id,
      { reason: "v2" },
      ctx
    )
    if (!v2.success) throw new Error("publish v2 failed")
    const retired = await retireVersion(
      db,
      admin,
      app.application.id,
      v1.data.version.id,
      ctx
    )
    expect(retired.success).toBe(true)

    const reverted = await revertVersion(
      db,
      admin,
      app.application.id,
      v1.data.version.id,
      { reason: "recover retired v1" },
      ctx
    )
    if (!reverted.success)
      throw new Error(`retired revert failed: ${reverted.msg}`)
    expect(reverted.data.version.status).toBe("draft")
    expect(reverted.data.version.versionNumber).toBeNull()
    expect(await moduleKeysOf(reverted.data.version.id)).toEqual(
      await moduleKeysOf(v1.data.version.id)
    )
    // History untouched: v1 stays retired at number 1, v2 stays published.
    const history = await db
      .select()
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.applicationId, app.application.id))
      .orderBy(asc(businessApplicationVersions.versionNumber))
    expect(
      history
        .filter((v) => v.versionNumber !== null)
        .map((v) => [v.versionNumber, v.status])
    ).toEqual([
      [1, "retired"],
      [2, "published"],
    ])

    const published = await publishVersion(
      db,
      admin,
      app.application.id,
      reverted.data.version.id,
      { reason: "recover retired v1" },
      ctx
    )
    if (!published.success) throw new Error(`publish failed: ${published.msg}`)
    expect(published.data.version.versionNumber).toBe(3)
    expect(published.data.version.modes[0]?.label.en).toBe("Main")
  })
})
