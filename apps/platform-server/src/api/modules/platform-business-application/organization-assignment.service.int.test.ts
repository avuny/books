import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq, inArray } from "@avuny/db"
import {
  appTypes,
  businessApplications,
  businessApplicationVersions,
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
import {
  listOrganizationAssignments,
  removeOrganizationAssignment,
  setOrganizationAssignment,
  setOrganizationPrimary,
} from "./organization-assignment.service.js"

/**
 * Issue #734 slice 2: assignment rules in the service. Pins must be published
 * versions of the same application, the first assignment is primary, exactly one
 * primary survives concurrent writers, the primary cannot be removed while others
 * are active, every mutation is audited, and one organization's assignments never
 * show in or change another's.
 */
const ctx = { ipAddress: "127.0.0.1" } as never
const tag = Date.now().toString(36)
let admin: PlatformAdmin
let orgA = ""
let orgB = ""
const apps: Record<
  string,
  { id: string; v1: string; v2: string; draft: string }
> = {}

const makeApp = async (name: string) => {
  const [app] = await db
    .insert(businessApplications)
    .values({
      key: `oas-${name}-${tag}`,
      labelEn: name,
      labelAr: name,
      descriptionEn: name,
      descriptionAr: name,
      icon: "app",
    })
    .returning()
  const mk = async (
    status: "published" | "draft",
    versionNumber: number | null
  ) =>
    (
      await db
        .insert(businessApplicationVersions)
        .values({ applicationId: app!.id, status, versionNumber })
        .returning()
    )[0]!.id
  apps[name] = {
    id: app!.id,
    v1: await mk("published", 1),
    v2: await mk("published", 2),
    draft: await mk("draft", null),
  }
}

const set = (
  org: string,
  name: string,
  version: "v1" | "v2" | "draft",
  makePrimary?: boolean
) =>
  setOrganizationAssignment(
    db,
    admin,
    org,
    apps[name]!.id,
    { versionId: apps[name]![version], makePrimary },
    ctx
  )

const active = async (org: string) => {
  const r = await listOrganizationAssignments(db, org)
  if (!r.success) throw new Error("list failed")
  return r.data.assignments.filter((a) => a.status === "active")
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const orgs = await db
    .insert(organizations)
    .values(
      ["a", "b"].map((s) => ({
        code: `oas${s}${tag}`,
        name: `Assign ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  orgA = orgs[0]!.id
  orgB = orgs[1]!.id
  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: `oas-${tag}@avuny.dev`,
      name: "Assign Admin",
      passwordHash: "x",
    })
    .returning()
  admin = a!
  for (const n of ["gb", "gym", "dental"]) await makeApp(n)
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(
      inArray(organizationBusinessApplications.organizationId, [orgA, orgB])
    )
  await db.delete(organizations).where(inArray(organizations.id, [orgA, orgB]))
  await db.delete(businessApplications).where(
    inArray(
      businessApplications.id,
      Object.values(apps).map((a) => a.id)
    )
  )
})

describe("organization assignments", () => {
  it("refuses a draft version and a version of another application", async () => {
    const draft = await set(orgA, "gb", "draft")
    expect(!draft.success && draft.error).toBe("VERSION_NOT_PUBLISHED")
    const cross = await setOrganizationAssignment(
      db,
      admin,
      orgA,
      apps.gb!.id,
      { versionId: apps.gym!.v1 },
      ctx
    )
    expect(!cross.success && cross.error).toBe("VERSION_NOT_FOUND")
    expect(await active(orgA)).toHaveLength(0)
  })

  it("makes the first assignment primary and keeps a second non-primary", async () => {
    const first = await set(orgA, "gb", "v1")
    expect(first.success && first.data.assignment.isPrimary).toBe(true)
    const second = await set(orgA, "gym", "v1")
    expect(second.success && second.data.assignment.isPrimary).toBe(false)
    const rows = await active(orgA)
    expect(rows).toHaveLength(2)
    expect(rows.filter((r) => r.isPrimary)).toHaveLength(1)
  })

  it("moves the pin, keeps the previous pin and never moves the primary", async () => {
    const r = await set(orgA, "gym", "v2")
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.assignment.pinnedVersionId).toBe(apps.gym!.v2)
    expect(r.data.assignment.previousPinnedVersionId).toBe(apps.gym!.v1)
    expect(r.data.assignment.isPrimary).toBe(false)
  })

  it("moves the primary and rejects removing the primary while others are active", async () => {
    const blocked = await removeOrganizationAssignment(
      db,
      admin,
      orgA,
      apps.gb!.id,
      ctx
    )
    expect(!blocked.success && blocked.error).toBe("PRIMARY_REQUIRED")
    const moved = await setOrganizationPrimary(
      db,
      admin,
      orgA,
      apps.gym!.id,
      ctx
    )
    expect(moved.success && moved.data.assignment.isPrimary).toBe(true)
    const rows = await active(orgA)
    expect(
      rows.filter((r) => r.isPrimary).map((r) => r.applicationKey)
    ).toEqual([`oas-gym-${tag}`])
  })

  it("leaves exactly one primary when two admins change it at once", async () => {
    await set(orgA, "dental", "v1")
    const results = await Promise.all([
      setOrganizationPrimary(db, admin, orgA, apps.gb!.id, ctx),
      setOrganizationPrimary(db, admin, orgA, apps.dental!.id, ctx),
      set(orgA, "gym", "v1", true),
      setOrganizationPrimary(db, admin, orgA, apps.gb!.id, ctx),
    ])
    expect(results.every((r) => r.success)).toBe(true)
    const rows = await active(orgA)
    expect(rows.filter((r) => r.isPrimary)).toHaveLength(1)
  })

  it("removes a non-primary, keeps history and can re-assign it", async () => {
    const rows = await active(orgA)
    const nonPrimary = rows.find((r) => !r.isPrimary)!
    const removed = await removeOrganizationAssignment(
      db,
      admin,
      orgA,
      nonPrimary.applicationId,
      ctx
    )
    expect(removed.success && removed.data.assignment.status).toBe("removed")
    expect(removed.success && removed.data.assignment.isPrimary).toBe(false)
    const again = await removeOrganizationAssignment(
      db,
      admin,
      orgA,
      nonPrimary.applicationId,
      ctx
    )
    expect(!again.success && again.error).toBe("ORG_ASSIGNMENT_NOT_FOUND")
    const all = await listOrganizationAssignments(db, orgA)
    expect(all.success && all.data.assignments).toHaveLength(3)
    const name = Object.entries(apps).find(
      ([, a]) => a.id === nonPrimary.applicationId
    )![0]
    const back = await set(orgA, name, "v1")
    expect(back.success && back.data.assignment.status).toBe("active")
    expect(back.success && back.data.assignment.isPrimary).toBe(false)
  })

  it("reports a `creation` origin as itself instead of calling it an admin's choice (#1568)", async () => {
    // Since #1551 organization creation writes this origin. The console used to cast every stored
    // value to `admin | backfill`, so a created row was described as an administrator's decision.
    const rows = await active(orgA)
    const target = rows[0]!
    await db
      .update(organizationBusinessApplications)
      .set({ source: "creation" })
      .where(eq(organizationBusinessApplications.id, target.id))
    const listed = await listOrganizationAssignments(db, orgA)
    const found =
      listed.success && listed.data.assignments.find((a) => a.id === target.id)
    expect(found && found.source).toBe("creation")
    await db
      .update(organizationBusinessApplications)
      .set({ source: "admin" })
      .where(eq(organizationBusinessApplications.id, target.id))
  })

  it("writes an audit row for each mutation kind", async () => {
    for (const action of [
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_SET,
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_PRIMARY_CHANGED,
      PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_REMOVED,
    ]) {
      const rows = await db
        .select()
        .from(platformAuditEvents)
        .where(eq(platformAuditEvents.action, action))
      const mine = rows.filter((r) => r.adminId === admin.id)
      expect(mine.length).toBeGreaterThan(0)
      expect(mine[0]!.after).toBeTruthy()
    }
  })

  it("keeps organizations isolated and rejects an unknown organization", async () => {
    expect(await active(orgB)).toHaveLength(0)
    const r = await set(orgB, "gb", "v1")
    expect(r.success && r.data.assignment.isPrimary).toBe(true)
    const a = await active(orgA)
    expect(a.every((x) => x.organizationId === orgA)).toBe(true)
    const b = await active(orgB)
    expect(b).toHaveLength(1)
    expect(b[0]!.organizationId).toBe(orgB)
    const missing = await set(
      "00000000-0000-4000-8000-000000000000",
      "gb",
      "v1"
    )
    expect(!missing.success && missing.error).toBe("ORGANIZATION_NOT_FOUND")
  })
})

/**
 * #2022: the admin path adopts a type too. Creation, the assignment backfill and the seed all fill
 * a null organisation type from the assigned application; this path is the one a human drives, and
 * it was the only writer that could leave an organisation holding an application and no type.
 */
describe("an admin assignment adopts the application's type (#2022)", () => {
  const t = Date.now().toString(36)
  let typeA = ""
  let typeB = ""
  let typedA = ""
  let typedB = ""
  let untyped = ""
  let vA = ""
  let vB = ""
  let vUntyped = ""
  let blank = ""
  let classified = ""

  const orgType = async (orgId: string) => {
    const [row] = await db
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, orgId))
    return row?.appTypeId ?? null
  }

  const mkApp = async (name: string, appTypeId: string | null) => {
    const [app] = await db
      .insert(businessApplications)
      .values({
        key: `oas-type-${name}-${t}`,
        labelEn: name,
        labelAr: name,
        descriptionEn: name,
        descriptionAr: name,
        icon: "app",
        appTypeId,
      })
      .returning()
    const [v] = await db
      .insert(businessApplicationVersions)
      .values({ applicationId: app!.id, status: "published", versionNumber: 1 })
      .returning()
    return { appId: app!.id, versionId: v!.id }
  }

  beforeAll(async () => {
    const types = await db
      .insert(appTypes)
      .values([
        { key: `oas-erp-${t}`, nameEn: "ERP", nameAr: "تخطيط" },
        { key: `oas-dental-${t}`, nameEn: "Dental", nameAr: "أسنان" },
      ])
      .returning()
    typeA = types[0]!.id
    typeB = types[1]!.id
    const a = await mkApp("typed-a", typeA)
    const b = await mkApp("typed-b", typeB)
    const u = await mkApp("untyped", null)
    typedA = a.appId
    vA = a.versionId
    typedB = b.appId
    vB = b.versionId
    untyped = u.appId
    vUntyped = u.versionId

    const orgs = await db
      .insert(organizations)
      .values([
        {
          code: `oastypeblank${t}`,
          name: `Blank ${t}`,
          defaultCurrency: "EGP",
          timezone: "UTC",
        },
        {
          code: `oastypeclass${t}`,
          name: `Classified ${t}`,
          defaultCurrency: "EGP",
          timezone: "UTC",
          appTypeId: typeB,
        },
      ])
      .returning()
    blank = orgs[0]!.id
    classified = orgs[1]!.id
  })

  afterAll(async () => {
    await db
      .delete(organizationBusinessApplications)
      .where(
        inArray(organizationBusinessApplications.organizationId, [
          blank,
          classified,
        ])
      )
    await db
      .delete(organizations)
      .where(inArray(organizations.id, [blank, classified]))
    await db
      .delete(businessApplicationVersions)
      .where(inArray(businessApplicationVersions.id, [vA, vB, vUntyped]))
    await db
      .delete(businessApplications)
      .where(inArray(businessApplications.id, [typedA, typedB, untyped]))
    await db.delete(appTypes).where(inArray(appTypes.id, [typeA, typeB]))
  })

  it("fills an unclassified organisation from the application it is given", async () => {
    const r = await setOrganizationAssignment(
      db,
      admin,
      blank,
      typedA,
      { versionId: vA },
      ctx
    )
    expect(r.success).toBe(true)
    expect(await orgType(blank)).toBe(typeA)
  })

  it("leaves a classification an admin already made", async () => {
    const r = await setOrganizationAssignment(
      db,
      admin,
      classified,
      typedB,
      { versionId: vB },
      ctx
    )
    expect(r.success).toBe(true)
    expect(await orgType(classified)).toBe(typeB)
  })

  it("invents nothing when the application has no type", async () => {
    const orgs = await db
      .insert(organizations)
      .values({
        code: `oastypeinvent${t}`,
        name: `Invent ${t}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      })
      .returning()
    const fresh = orgs[0]!.id
    try {
      const r = await setOrganizationAssignment(
        db,
        admin,
        fresh,
        untyped,
        { versionId: vUntyped },
        ctx
      )
      expect(r.success).toBe(true)
      expect(await orgType(fresh)).toBeNull()
    } finally {
      await db
        .delete(organizationBusinessApplications)
        .where(
          eq(organizationBusinessApplications.organizationId, fresh)
        )
      await db.delete(organizations).where(eq(organizations.id, fresh))
    }
  })
})
