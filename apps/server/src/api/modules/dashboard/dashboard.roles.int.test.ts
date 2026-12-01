import { beforeAll, describe, expect, it } from "vitest"
import {
  DASHBOARD_WIDGET_IDS,
  RoleErrorCode,
  parsePermissionKey,
  type DashboardLayout,
  type PermissionKey,
} from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
} from "@avuny/db"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Role matrix on a real database (TEST-PLAN AC1, AC2, AC3, AC6): managed members with real roles and
 * statements, real permission checker, real layout and widget routes. New dashboard coverage, separate
 * from the existing role and entitlement suites. Members are inserted directly because the invitation
 * flow needs email delivery; the checker reads the same tables either way.
 */
describe("dashboard role matrix (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  const enable = async (orgId: string, module: string) => {
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId, key: `module.${module}`, kind: "module", value: true, reason: "dashboard test" })
      .onConflictDoNothing()
    await db
      .insert(organizationModules)
      .values({ orgId, moduleKey: `module.${module}`, enabled: true })
      .onConflictDoNothing()
  }

  /** A signed-in managed member whose only permissions are the given statements. */
  const member = async (
    orgId: string,
    statements: { key: PermissionKey; effect?: "allow" | "deny" }[]
  ) => {
    const user = await createUser(t.app)
    const [m] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db
      .insert(roles)
      .values({ orgId, name: `Test ${uniqueId()}` })
      .returning()
    if (statements.length) {
      await db.insert(rolePermissions).values(
        statements.map((s) => ({
          roleId: role!.id,
          effect: s.effect ?? "allow",
          ...parsePermissionKey(s.key),
        })) as never
      )
    }
    await db.insert(organizationUserRoles).values({ orgId, orgUserId: m!.id, roleId: role!.id })
    return user
  }

  it("shows each caller only the widgets their permissions allow, and refuses the rest directly", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enable(org.id, "accounting")
    await enable(org.id, "sales")
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
    const base = `/dashboard/organizations/${org.id}`
    const ids = async (u: { api: typeof owner.api }) =>
      expectOk(await u.api.get<DashboardLayout>(`${base}/layout`), 200).widgets.map((w) => w.id)

    // Owner: implicit full access (AC1).
    const ownerIds = await ids(owner)
    expect(ownerIds).toContain("income")
    expect(ownerIds).toContain("sales")

    // Sales reader: sales widgets, no ledger widgets (AC2).
    const seller = await member(org.id, [{ key: "read:sales-invoice" }])
    const sellerIds = await ids(seller)
    expect(sellerIds).toContain("sales")
    expect(sellerIds).not.toContain("income")
    expectFailure(
      await seller.api.get(`${base}/widgets/income`),
      403,
      RoleErrorCode.ROLE_PERMISSION_DENIED
    )
    expectOk(await seller.api.get(`${base}/widgets/sales`), 200)

    // Accountant: ledger widgets, no sales invoice widget (AC2).
    const accountant = await member(org.id, [{ key: "read:accounting" }])
    const accountantIds = await ids(accountant)
    expect(accountantIds).toContain("income")
    expect(accountantIds).not.toContain("sales")
    expectFailure(
      await accountant.api.get(`${base}/widgets/sales`),
      403,
      RoleErrorCode.ROLE_PERMISSION_DENIED
    )

    // A member with no statements: empty layout and every widget refused (AC6).
    const nobody = await member(org.id, [])
    expect(await ids(nobody)).toEqual([])
    expectFailure(
      await nobody.api.get(`${base}/widgets/income`),
      403,
      RoleErrorCode.ROLE_PERMISSION_DENIED
    )

    // Explicit deny beats allow (AC3).
    const denied = await member(org.id, [
      { key: "read:accounting" },
      { key: "read:sales-invoice" },
      { key: "read:accounting", effect: "deny" },
    ])
    const deniedIds = await ids(denied)
    expect(deniedIds).not.toContain("income")
    expect(deniedIds).toContain("sales")
    expectFailure(
      await denied.api.get(`${base}/widgets/income`),
      403,
      RoleErrorCode.ROLE_PERMISSION_DENIED
    )
  })

  it("keeps a member of one organization out of another, whatever their role there", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    await enable(a.org.id, "accounting")
    await recomputeEntitlements(db, a.org.id, { cause: "dashboard_test" })
    const inA = await member(a.org.id, [{ key: "read:accounting" }])
    const res = await inA.api.get(`/dashboard/organizations/${b.org.id}/layout`)
    expect([403, 404]).toContain(res.status)
    expect(res.body?.success).toBe(false)
  })
  it("layout lists exactly the widgets a mixed-role member may open, in registry order", async () => {
    // The layout checks permissions together and shares answers inside one request. This pins that the
    // result still equals the per-widget direct answer for an allow plus an explicit deny plus a
    // composite input held alone.
    const { org } = await createUserWithOrganization(t.app)
    await enable(org.id, "accounting")
    await enable(org.id, "sales")
    await enable(org.id, "inventory")
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
    const base = `/dashboard/organizations/${org.id}`
    const mixed = await member(org.id, [
      { key: "read:accounting" },
      { key: "read:sales-invoice" },
      { key: "read:sales-invoice", effect: "deny" },
      { key: "read:item" },
    ])
    const layout = expectOk(await mixed.api.get<DashboardLayout>(`${base}/layout`), 200).widgets.map((w) => w.id)
    // Allowed means "not refused": a widget may still answer another status (for example a failing read),
    // but a refused one is 403 (not allowed) or 404 (module off / unknown).
    const direct: string[] = []
    const statuses: Record<string, number> = {}
    for (const id of DASHBOARD_WIDGET_IDS) {
      const res = await mixed.api.get(`${base}/widgets/${id}`)
      statuses[id] = res.status
      if (res.status !== 403 && res.status !== 404) direct.push(id)
    }
    expect(layout.length).toBeGreaterThan(0)
    expect(layout).not.toContain("sales")
    expect(layout).not.toContain("stock_snapshot")
    expect({ layout: [...layout].sort(), statuses }).toEqual({ layout: [...direct].sort(), statuses })
    const order = DASHBOARD_WIDGET_IDS.filter((id) => layout.includes(id))
    expect(layout).toEqual(order)
  })
})
