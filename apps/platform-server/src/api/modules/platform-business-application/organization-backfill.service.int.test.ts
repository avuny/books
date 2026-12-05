import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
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
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { setOrganizationAssignment } from "./organization-assignment.service.js"
import {
  backfillGeneralBusiness,
  rollbackGeneralBusinessBackfill,
} from "./organization-backfill.service.js"

/**
 * Issue #734 slice 4 (BA-D1): the General Business backfill is dry-run first,
 * idempotent, reversible and never overwrites an organization's existing
 * assignments. Every call is scoped to this file's own organizations so it
 * cannot touch rows other tests own. Nothing here is a production run.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)
const key = `orb-gb-${tag}`
let admin: PlatformAdmin
let gbId = ""
let v1 = ""
let v2 = ""
let otherId = ""
let otherV = ""
let o: string[] = []

const rows = (org: string) =>
  db
    .select()
    .from(organizationBusinessApplications)
    .where(eq(organizationBusinessApplications.organizationId, org))

const makeApp = async (k: string) =>
  (
    await db
      .insert(businessApplications)
      .values({
        key: k,
        labelEn: k,
        labelAr: k,
        descriptionEn: k,
        descriptionAr: k,
        icon: "app",
      })
      .returning()
  )[0]!.id

const makeVersion = async (
  applicationId: string,
  status: "published" | "draft",
  n: number | null
) =>
  (
    await db
      .insert(businessApplicationVersions)
      .values({ applicationId, status, versionNumber: n })
      .returning()
  )[0]!.id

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
        code: `orb${s}${tag}`,
        name: `Backfill ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  o = made.map((m) => m.id)
  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `orb-${tag}@avuny.dev`,
      name: "Backfill Admin",
      passwordHash: "x",
    })
    .returning()
  admin = a!
  gbId = await makeApp(key)
  otherId = await makeApp(`orb-other-${tag}`)
  otherV = await makeVersion(otherId, "published", 1)
  // org d already has its own assignment; it must never be touched.
  await setOrganizationAssignment(
    db,
    admin,
    o[3]!,
    otherId,
    { versionId: otherV },
    ctx
  )
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, o))
  await db.delete(organizations).where(inArray(organizations.id, o))
  await db
    .delete(businessApplications)
    .where(inArray(businessApplications.id, [gbId, otherId]))
})

describe("General Business backfill", () => {
  it("refuses to run until General Business has a published version", async () => {
    await makeVersion(gbId, "draft", null)
    const r = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: true, applicationKey: key, organizationIds: o },
      ctx
    )
    expect(!r.success && r.error).toBe("GENERAL_BUSINESS_NOT_PUBLISHED")
  })

  it("dry-run lists the eligible organizations and writes nothing", async () => {
    v1 = await makeVersion(gbId, "published", 1)
    v2 = await makeVersion(gbId, "published", 2)
    const r = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: true, applicationKey: key, organizationIds: o },
      ctx
    )
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.versionId).toBe(v2)
    expect(r.data.eligibleOrganizationIds.sort()).toEqual(
      [o[0]!, o[1]!, o[2]!].sort()
    )
    expect(r.data.skippedWithAssignments).toBe(1)
    expect(r.data.assigned).toBe(0)
    expect(await rows(o[0]!)).toHaveLength(0)
  })

  it("applies to organizations with no assignment and leaves an existing one untouched", async () => {
    const r = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: false, applicationKey: key, organizationIds: o },
      ctx
    )
    expect(r.success && r.data.assigned).toBe(3)
    const a = (await rows(o[0]!))[0]!
    expect(a).toMatchObject({
      applicationId: gbId,
      pinnedVersionId: v2,
      isPrimary: true,
      status: "active",
      source: "backfill",
    })
    const d = await rows(o[3]!)
    expect(d).toHaveLength(1)
    expect(d[0]!.applicationId).toBe(otherId)
    expect(d[0]!.source).toBe("admin")
  })

  it("is idempotent: a second run changes nothing", async () => {
    const before = (await rows(o[0]!))[0]!
    const r = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: false, applicationKey: key, organizationIds: o },
      ctx
    )
    expect(r.success && r.data.assigned).toBe(0)
    expect(r.success && r.data.eligibleOrganizationIds).toHaveLength(0)
    const after = (await rows(o[0]!))[0]!
    expect(after.id).toBe(before.id)
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime())
  })

  it("rolls back untouched rows and keeps rows an admin changed", async () => {
    // Org b gets a second application; org c is re-pinned. Both are "modified".
    await setOrganizationAssignment(
      db,
      admin,
      o[1]!,
      otherId,
      { versionId: otherV },
      ctx
    )
    await setOrganizationAssignment(
      db,
      admin,
      o[2]!,
      gbId,
      { versionId: v1 },
      ctx
    )
    const dry = await rollbackGeneralBusinessBackfill(
      db,
      admin,
      { dryRun: true, organizationIds: o },
      ctx
    )
    expect(dry.success && dry.data.removableOrganizationIds).toEqual([o[0]!])
    expect(dry.success && dry.data.keptModified).toBe(2)
    expect(await rows(o[0]!)).toHaveLength(1)
    const real = await rollbackGeneralBusinessBackfill(
      db,
      admin,
      { dryRun: false, organizationIds: o },
      ctx
    )
    expect(real.success && real.data.removed).toBe(1)
    expect(await rows(o[0]!)).toHaveLength(0)
    expect(await rows(o[1]!)).toHaveLength(2)
    expect((await rows(o[2]!))[0]!.pinnedVersionId).toBe(v1)
    expect(await rows(o[3]!)).toHaveLength(1)
  })

  it("audits apply and rollback, and a rolled-back organization is eligible again", async () => {
    for (const action of [
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_BACKFILLED,
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_BACKFILL_ROLLED_BACK,
    ]) {
      const found = await db
        .select()
        .from(platformAuditEvents)
        .where(eq(platformAuditEvents.action, action))
      expect(found.some((r) => r.adminId === admin.id)).toBe(true)
    }
    const again = await backfillGeneralBusiness(
      db,
      admin,
      { dryRun: true, applicationKey: key, organizationIds: o },
      ctx
    )
    expect(again.success && again.data.eligibleOrganizationIds).toEqual([o[0]!])
  })
})
