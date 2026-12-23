import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  appCatalogSnapshotModules,
  appCatalogSnapshots,
  appCatalogSnapshotWidgets,
  businessApplicationModes,
  businessApplicationVersionModes,
  businessApplicationVersions,
  businessApplications,
  currencies,
  organizationBusinessApplications,
  organizations,
  parties,
  platformAdmins,
  platformAuditEvents,
  salesOrders,
  timezones,
  type PlatformAdmin,
} from "@avuny/db"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { setOrganizationAssignment } from "./organization-assignment.service.js"
import {
  migrateRollout,
  previewRollout,
  rollbackOrganizationPin,
} from "./organization-rollout.service.js"
import {
  publishVersion,
  retireVersion,
  revertVersion,
} from "./platform-business-application.service.js"
import {
  APP_MODULE_CATALOG,
  APP_WIDGET_CATALOG,
} from "@avuny/contracts/app-catalog"

/**
 * Issue #734 slice 3: rollout preview, explicit pin migration and rollback.
 * Publishing a version moves nobody; migration is explicit, can be limited to
 * chosen organizations, dry-run writes nothing, and rollback returns an
 * organization to its previous published pin.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)
let admin: PlatformAdmin
let appId = ""
let otherAppId = ""
let v1 = ""
let v2 = ""
let v3 = ""
let draft = ""
let otherV1 = ""
const orgs: string[] = []
const extraApps: string[] = []

const version = async (
  applicationId: string,
  status: "published" | "draft",
  n: number | null,
  modes: string[] = []
) => {
  const [v] = await db
    .insert(businessApplicationVersions)
    .values({ applicationId, status, versionNumber: n })
    .returning()
  for (const [index, key] of modes.entries()) {
    const existing = await db
      .select()
      .from(businessApplicationModes)
      .where(eq(businessApplicationModes.applicationId, applicationId))
    let mode = existing.find((m) => m.key === key)
    if (!mode)
      [mode] = await db
        .insert(businessApplicationModes)
        .values({ applicationId, key })
        .returning()
    await db.insert(businessApplicationVersionModes).values({
      versionId: v!.id,
      modeId: mode!.id,
      labelEn: key,
      labelAr: key,
      icon: "app",
      sortOrder: index,
      isDefault: index === 0,
    })
  }
  return v!.id
}

const app = async (name: string) =>
  (
    await db
      .insert(businessApplications)
      .values({
        key: `orl-${name}-${tag}`,
        labelEn: name,
        labelAr: name,
        descriptionEn: name,
        descriptionAr: name,
        icon: "app",
      })
      .returning()
  )[0]!.id

const assign = (org: string, applicationId: string, versionId: string) =>
  setOrganizationAssignment(db, admin, org, applicationId, { versionId }, ctx)

const pin = async (org: string, applicationId = appId) =>
  (
    await db
      .select()
      .from(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.organizationId, org))
  ).find((r) => r.applicationId === applicationId)!

/** Publish validates against the current catalog snapshot; seed one (#1976 walk). */
const seedCurrentSnapshot = async () => {
  await db
    .update(appCatalogSnapshots)
    .set({ isCurrent: false })
    .where(eq(appCatalogSnapshots.isCurrent, true))
  const [snap] = await db
    .insert(appCatalogSnapshots)
    .values({
      version: `orl-${tag}-${Math.random().toString(36).slice(2)}`,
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
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const rows = await db
    .insert(organizations)
    .values(
      ["a", "b", "c"].map((s) => ({
        code: `orl${s}${tag}`,
        name: `Rollout ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  orgs.push(...rows.map((r) => r.id))
  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `orl-${tag}@avuny.dev`,
      name: "Rollout Admin",
      passwordHash: "x",
    })
    .returning()
  admin = a!
  appId = await app("main")
  otherAppId = await app("other")
  v1 = await version(appId, "published", 1, ["sales", "reports"])
  v2 = await version(appId, "published", 2, ["sales"])
  v3 = await version(appId, "published", 3, ["sales", "pos"])
  draft = await version(appId, "draft", null)
  otherV1 = await version(otherAppId, "published", 1)
  await assign(orgs[0]!, appId, v1)
  await assign(orgs[1]!, appId, v1)
  await assign(orgs[2]!, appId, v2)
  await assign(orgs[0]!, otherAppId, otherV1)
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, orgs))
  await db.delete(organizations).where(inArray(organizations.id, orgs))
  await db
    .delete(businessApplications)
    .where(inArray(businessApplications.id, [appId, otherAppId, ...extraApps]))
})

describe("rollout", () => {
  it("publishing moved nobody; preview lists who would move and what they lose", async () => {
    const r = await previewRollout(db, appId, v2)
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.alreadyOnTarget).toBe(1)
    expect(r.data.affected.map((a) => a.organizationId).sort()).toEqual(
      [orgs[0]!, orgs[1]!].sort()
    )
    expect(r.data.affected[0]!.removedModeKeys).toEqual(["reports"])
    expect(r.data.affected.every((a) => !a.stale)).toBe(true)
  })

  it("refuses a draft or another application's version as the target", async () => {
    const d = await previewRollout(db, appId, draft)
    expect(!d.success && d.error).toBe("VERSION_NOT_PUBLISHED")
    const x = await previewRollout(db, appId, otherV1)
    expect(!x.success && x.error).toBe("VERSION_NOT_FOUND")
  })

  it("dry-run reports the move and writes nothing", async () => {
    const r = await migrateRollout(db, admin, appId, v2, { dryRun: true }, ctx)
    expect(r.success && r.data.migrated).toHaveLength(2)
    expect((await pin(orgs[0]!)).pinnedVersionId).toBe(v1)
  })

  it("migrates only the chosen organizations and skips the rest with a reason", async () => {
    const r = await migrateRollout(
      db,
      admin,
      appId,
      v2,
      { organizationIds: [orgs[0]!, orgs[2]!], dryRun: false },
      ctx
    )
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.migrated.map((m) => m.organizationId)).toEqual([orgs[0]!])
    expect(r.data.skipped.map((s) => s.reason)).toEqual([
      "already on the target version",
    ])
    const a = await pin(orgs[0]!)
    expect(a.pinnedVersionId).toBe(v2)
    expect(a.previousPinnedVersionId).toBe(v1)
    expect((await pin(orgs[1]!)).pinnedVersionId).toBe(v1)
    // The other application of the same organization is untouched.
    expect((await pin(orgs[0]!, otherAppId)).pinnedVersionId).toBe(otherV1)
  })

  it("rolls back to the previous pin, swaps, and refuses with no previous pin", async () => {
    const back = await rollbackOrganizationPin(db, admin, orgs[0]!, appId, ctx)
    expect(back.success && back.data.assignment.pinnedVersionId).toBe(v1)
    expect(back.success && back.data.assignment.previousPinnedVersionId).toBe(
      v2
    )
    const none = await rollbackOrganizationPin(db, admin, orgs[1]!, appId, ctx)
    expect(!none.success && none.error).toBe("NO_PREVIOUS_PIN")
  })

  it("refuses rollback to a previous version that is no longer published", async () => {
    await migrateRollout(
      db,
      admin,
      appId,
      v3,
      { organizationIds: [orgs[1]!], dryRun: false },
      ctx
    )
    await db
      .update(businessApplicationVersions)
      .set({ status: "retired" })
      .where(eq(businessApplicationVersions.id, v1))
    const r = await rollbackOrganizationPin(db, admin, orgs[1]!, appId, ctx)
    expect(!r.success && r.error).toBe("VERSION_NOT_PUBLISHED")
    const preview = await previewRollout(db, appId, v3)
    expect(preview.success).toBe(true)
    if (!preview.success) return
    const stale = preview.data.affected.find(
      (a) => a.organizationId === orgs[0]!
    )
    expect(stale?.stale).toBe(true)
  })

  it("audits migrate and rollback, and an unknown organization is a domain error", async () => {
    for (const action of [
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_MIGRATED,
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_ROLLED_BACK,
    ]) {
      const rows = await db
        .select()
        .from(platformAuditEvents)
        .where(eq(platformAuditEvents.action, action))
      expect(rows.some((r) => r.adminId === admin.id)).toBe(true)
    }
    const r = await rollbackOrganizationPin(
      db,
      admin,
      "00000000-0000-4000-8000-000000000000",
      appId,
      ctx
    )
    expect(!r.success && r.error).toBe("ORGANIZATION_NOT_FOUND")
  })

  it("leaves a soft-deleted organization out of preview and migrate", async () => {
    const [d] = await db
      .insert(organizations)
      .values({
        code: `orld${tag}`,
        name: `Rollout deleted ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      })
      .returning()
    orgs.push(d!.id)
    await assign(d!.id, appId, v2)
    const before = await previewRollout(db, appId, v3)
    expect(
      before.success &&
        before.data.affected.some((a) => a.organizationId === d!.id)
    ).toBe(true)
    await db
      .update(organizations)
      .set({ deletedAt: new Date() })
      .where(eq(organizations.id, d!.id))
    const after = await previewRollout(db, appId, v3)
    expect(
      after.success &&
        after.data.affected.some((a) => a.organizationId === d!.id)
    ).toBe(false)
    const all = await migrateRollout(
      db,
      admin,
      appId,
      v3,
      { dryRun: false },
      ctx
    )
    expect(
      all.success && all.data.migrated.some((m) => m.organizationId === d!.id)
    ).toBe(false)
    const named = await migrateRollout(
      db,
      admin,
      appId,
      v3,
      { organizationIds: [d!.id], dryRun: false },
      ctx
    )
    expect(
      named.success && named.data.skipped.map((s) => s.organizationId)
    ).toEqual([d!.id])
    expect((await pin(d!.id)).pinnedVersionId).toBe(v2)
  })

  /**
   * #1976 (supersedes the #625 slice 3 G4-3 boundary): a retired previous pin no
   * longer destroys recovery. Pin v1, roll out v2, retire v1: rollback to the
   * previous pin is still refused, but version-revert now clones the retired v1
   * into a draft (history never mutated); publishing that draft and re-pinning
   * recovers, and from there rollback swaps again. Every step's assignment and
   * audit row is asserted.
   */
  it("retired previous pin: rollback refuses, revert clones retired v1 to a draft, publish and re-pin recovers", async () => {
    const [org] = await db
      .insert(organizations)
      .values({
        code: `orlret${tag}`,
        name: `Rollout retired ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      })
      .returning()
    orgs.push(org!.id)
    const retiredAppId = await app("retired-previous")
    extraApps.push(retiredAppId)
    const rv1 = await version(retiredAppId, "published", 1, [
      "sales",
      "reports",
    ])
    const rv2 = await version(retiredAppId, "published", 2, ["sales"])

    await assign(org!.id, retiredAppId, rv1)
    const migrated = await migrateRollout(
      db,
      admin,
      retiredAppId,
      rv2,
      { organizationIds: [org!.id], dryRun: false },
      ctx
    )
    expect(migrated.success && migrated.data.migrated).toHaveLength(1)
    let row = await pin(org!.id, retiredAppId)
    expect(row.pinnedVersionId).toBe(rv2)
    expect(row.previousPinnedVersionId).toBe(rv1)

    const retired = await retireVersion(db, admin, retiredAppId, rv1, ctx)
    expect(retired.success).toBe(true)

    const rollback = await rollbackOrganizationPin(
      db,
      admin,
      org!.id,
      retiredAppId,
      ctx
    )
    expect(!rollback.success && rollback.error).toBe("VERSION_NOT_PUBLISHED")
    row = await pin(org!.id, retiredAppId)
    expect(row.pinnedVersionId).toBe(rv2)
    expect(row.previousPinnedVersionId).toBe(rv1)

    const revert = await revertVersion(
      db,
      admin,
      retiredAppId,
      rv1,
      { reason: "recover retired previous pin" },
      ctx
    )
    if (!revert.success) throw new Error(`retired revert failed: ${revert.msg}`)
    expect(revert.data.version.status).toBe("draft")
    expect(revert.data.version.versionNumber).toBeNull()
    // The retired source is untouched: still retired, still number 1.
    const sourceAfter = (
      await db
        .select()
        .from(businessApplicationVersions)
        .where(eq(businessApplicationVersions.id, rv1))
    )[0]!
    expect(sourceAfter.status).toBe("retired")
    expect(sourceAfter.versionNumber).toBe(1)
    const clonedModes = await db
      .select()
      .from(businessApplicationVersionModes)
      .where(
        eq(businessApplicationVersionModes.versionId, revert.data.version.id)
      )
    expect(clonedModes).toHaveLength(2)

    // Recovery: publish the cloned draft as v3, then re-pin to it.
    await seedCurrentSnapshot()
    const published = await publishVersion(
      db,
      admin,
      retiredAppId,
      revert.data.version.id,
      { reason: "recover retired previous pin" },
      ctx
    )
    if (!published.success)
      throw new Error(`publish after retired revert failed: ${published.msg}`)
    expect(published.data.version.versionNumber).toBe(3)
    const rv3 = published.data.version.id
    const repinned = await assign(org!.id, retiredAppId, rv3)
    expect(repinned.success).toBe(true)
    row = await pin(org!.id, retiredAppId)
    expect(row.pinnedVersionId).toBe(rv3)
    expect(row.previousPinnedVersionId).toBe(rv2)

    // Reversibility is restored: rollback swaps back to v2.
    const back = await rollbackOrganizationPin(
      db,
      admin,
      org!.id,
      retiredAppId,
      ctx
    )
    expect(back.success && back.data.assignment.pinnedVersionId).toBe(rv2)
    expect(back.success && back.data.assignment.previousPinnedVersionId).toBe(
      rv3
    )

    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(eq(platformAuditEvents.adminId, admin.id))
    const forAssignment = audits.filter((a) => a.resourceId === row.id)
    expect(
      forAssignment.some(
        (a) => a.action === PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_MIGRATED
      )
    ).toBe(true)
    expect(
      forAssignment.some(
        (a) => a.action === PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_SET
      )
    ).toBe(true)
    expect(
      forAssignment.some(
        (a) => a.action === PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_ROLLED_BACK
      )
    ).toBe(true)
    expect(
      audits.some(
        (a) =>
          a.action === PLATFORM_AUDIT_ACTIONS.BA_VERSION_RETIRED &&
          a.resourceId === rv1
      )
    ).toBe(true)
    expect(
      audits.some(
        (a) =>
          a.action === PLATFORM_AUDIT_ACTIONS.BA_VERSION_REVERTED &&
          a.resourceId === rv3
      )
    ).toBe(true)
  })
})

/**
 * #624 criterion 7: "POS rollback does not discard durable transactions."
 *
 * The rollback above is proven to move the pin and to refuse safely; what no test said was that the
 * business rows written while the newer version was live are still there afterwards. They are the
 * reason the criterion exists: a cashier's sale is durable, and rolling an application version back
 * is a configuration decision that must not reach it.
 *
 * The rollback service touches one assignment row and writes one audit row, in one transaction. This
 * test writes a real sales order for the organisation first, rolls back, and then reads that order
 * back field by field.
 */
describe("a rollback leaves durable transactions alone (#624 criterion 7)", () => {
  const t2 = Date.now().toString(36)
  let org = ""
  let posApp = ""
  let older = ""
  let newer = ""
  let partyId = ""
  let orderId = ""

  beforeAll(async () => {
    const [o] = await db
      .insert(organizations)
      .values({
        code: `orlpos${t2}`,
        name: `Rollback durable ${t2}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      })
      .returning()
    org = o!.id
    orgs.push(org)
    posApp = await app(`pos${t2}`)
    extraApps.push(posApp)
    older = await version(posApp, "published", 1, ["sales"])
    newer = await version(posApp, "published", 2, ["sales", "pos"])
    // Assign the older pin first, then move to the newer one, so the assignment carries the
    // previous pin a rollback needs.
    await assign(org, posApp, older)
    await assign(org, posApp, newer)

    const [party] = await db
      .insert(parties)
      .values({
        orgId: org,
        partyType: "PERSON",
        displayName: `Cash sale ${t2}`,
      })
      .returning()
    partyId = party!.id
    const [order] = await db
      .insert(salesOrders)
      .values({
        orgId: org,
        number: `SO-${t2
          .replace(/[^0-9]/g, "")
          .slice(0, 6)
          .padStart(6, "1")}`,
        partyId,
        orderDate: "2026-12-22",
        currency: "EGP",
        status: "DRAFT",
      })
      .returning()
    orderId = order!.id
  })

  afterAll(async () => {
    await db.delete(salesOrders).where(eq(salesOrders.orgId, org))
    await db.delete(parties).where(eq(parties.orgId, org))
  })

  it("moves the pin back and leaves the sale exactly as it was written", async () => {
    const before = (
      await db.select().from(salesOrders).where(eq(salesOrders.id, orderId))
    )[0]!
    expect((await pin(org, posApp)).pinnedVersionId).toBe(newer)

    const back = await rollbackOrganizationPin(db, admin, org, posApp, ctx)
    expect(back.success).toBe(true)
    expect((await pin(org, posApp)).pinnedVersionId).toBe(older)

    const after = (
      await db.select().from(salesOrders).where(eq(salesOrders.id, orderId))
    )[0]!
    // Field by field, not "still exists": a rewrite that kept the row but moved an amount or a
    // status would pass a mere existence check and still have discarded the transaction.
    expect(after).toMatchObject({
      id: before.id,
      orgId: before.orgId,
      number: before.number,
      partyId: before.partyId,
      orderDate: before.orderDate,
      status: before.status,
      currency: before.currency,
      totalAmount: before.totalAmount,
      subtotalAmount: before.subtotalAmount,
      taxAmount: before.taxAmount,
      updatedAt: before.updatedAt,
    })
  })
})
