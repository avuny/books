import { beforeAll, describe, expect, it } from "vitest"
import {
  DASHBOARD_WIDGET_IDS,
  DASHBOARD_WIDGETS,
  RoleErrorCode,
  parsePermissionKey,
  type AccountMappingListResponse,
  type DashboardLayout,
  type PermissionKey,
} from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import { getPermissionChecker } from "../role/index.js"
import { getAccountingService } from "../accounting/deps.js"
import {
  organizationEntitlementOverrides,
  organizationModules,
  organizationUserRoles,
  organizationUsers,
  rolePermissions,
  roles,
  salesInvoices,
  salesOrders,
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

  type MemberStatement =
    | { key: PermissionKey; effect?: "allow" | "deny" }
    /** A shape a PermissionKey cannot spell, such as the Viewer's `allow("*", "read")`. */
    | { resource: string; action: string; effect?: "allow" | "deny"; resourceId?: string }

  /** A signed-in managed member whose only permissions are the given statements. */
  const member = async (orgId: string, statements: MemberStatement[]) => {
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
          ...("key" in s
            ? parsePermissionKey(s.key)
            : { resource: s.resource, action: s.action, resourceId: s.resourceId ?? "*" }),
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

    // Sales reader: sales widgets, no ledger widgets (AC2). The sales KPI is a money figure, so
    // since #1182 it also needs the financial grant; the ledger tiles still need `read:accounting`,
    // which this member does not hold.
    const seller = await member(org.id, [
      { key: "read:sales-invoice" },
      { key: "read_financial:accounting" },
    ])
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
    const accountant = await member(org.id, [
      { key: "read:accounting" },
      { key: "read_financial:accounting" },
    ])
    const accountantIds = await ids(accountant)
    expect(accountantIds).toContain("income")
    expect(accountantIds).not.toContain("sales")
    expectFailure(
      await accountant.api.get(`${base}/widgets/sales`),
      403,
      RoleErrorCode.ROLE_PERMISSION_DENIED
    )

    // Viewer (#1182): `allow("*", "read")` covers every read action, including `read:accounting`,
    // and it must still not reach a money figure, because `read_financial` is its own action and
    // RBAC compares the action token exactly. Everything that is not money must still appear.
    const viewer = await member(org.id, [{ resource: "*", action: "read" }])
    const viewerIds = await ids(viewer)
    for (const money of [
      "income",
      "expenses",
      "net_profit",
      "cash_on_hand",
      "cash_breakdown",
      "stock_value",
      "sales",
      "receivables",
      "purchases",
      "payables",
      "main_chart",
    ]) {
      expect(viewerIds, `Viewer must not see ${money}`).not.toContain(money)
    }
    expect(viewerIds).toContain("stock_snapshot")
    expectFailure(
      await viewer.api.get(`${base}/widgets/income`),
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
      { key: "read_financial:accounting" },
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

  it("hides money figures inside document widgets from a Viewer, but shows them with the grant (#1224)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enable(org.id, "accounting")
    await enable(org.id, "sales")
    await enable(org.id, "purchasing")
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
    const base = `/dashboard/organizations/${org.id}`

    const customer = expectOk(
      await owner.api.post<{ id: string }>(
        `/party/organizations/${org.id}/parties`,
        {
          json: {
            partyType: "ORGANIZATION",
            displayName: "Redaction Customer",
            legalName: "Redaction Customer Ltd",
            roles: ["CUSTOMER"],
          },
        }
      ),
      201
    )
    const [order] = await db
      .insert(salesOrders)
      .values({
        orgId: org.id,
        number: "SO-000001",
        partyId: customer.id,
        orderDate: "2020-01-01",
        currency: org.defaultCurrency,
      })
      .returning()
    // One posted invoice, long past due, so it is both the newest activity row and an
    // overdue-receivables attention row. Direct insert, same shape as the W14 test.
    await db.insert(salesInvoices).values({
      orgId: org.id,
      number: "INV-000001",
      salesOrderId: order!.id,
      partyId: customer.id,
      customerNameSnapshot: "Redaction Customer Ltd",
      invoiceDate: "2020-01-01",
      dueDate: "2020-01-01",
      currency: org.defaultCurrency,
      subtotalAmount: 1000,
      taxAmount: 100,
      totalAmount: 1100,
      status: "POSTED",
      postedAt: new Date(Date.UTC(2020, 0, 1, 10, 1)),
    })

    type AttentionRows = { rows: { key: string; count: number; amount?: string; currency?: string }[] }
    type ActivityRows = {
      rows: { type: string; number: string; amount: string | null; currency: string | null }[]
    }
    const widgetRows = async <T>(u: { api: typeof owner.api }, id: string): Promise<T[]> => {
      const widget = expectOk(
        await u.api.get<{ id: string; scope: "organization"; data: { rows: T[] } }>(
          `${base}/widgets/${id}`
        ),
        200
      )
      return widget.data.rows
    }

    // Viewer (#1182 shape): allow("*", "read") covers every document read, but read_financial
    // is its own action, so the widgets stay in the layout while every money figure is gone.
    const viewer = await member(org.id, [{ resource: "*", action: "read" }])
    const viewerIds = expectOk(
      await viewer.api.get<DashboardLayout>(`${base}/layout`),
      200
    ).widgets.map((w) => w.id)
    expect(viewerIds).toContain("attention")
    expect(viewerIds).toContain("recent_activity")

    const viewerActivity = await widgetRows<ActivityRows["rows"][number]>(viewer, "recent_activity")
    const viewerInvoice = viewerActivity.find((r) => r.number === "INV-000001")
    expect(viewerInvoice).toBeDefined()
    expect(viewerInvoice!.amount).toBeNull()
    expect(viewerInvoice!.currency).toBeNull()
    expect(viewerActivity.every((r) => r.amount === null)).toBe(true)

    const viewerAttention = await widgetRows<AttentionRows["rows"][number]>(viewer, "attention")
    expect(viewerAttention.every((r) => r.amount === undefined)).toBe(true)
    expect(viewerAttention.every((r) => r.currency === undefined)).toBe(true)

    // The same documents with the financial grant: the amounts are there, which also proves
    // the arrange produced the overdue row instead of the assertions passing vacuously.
    const granted = await member(org.id, [
      { key: "read:sales-invoice" },
      { key: "read_financial:accounting" },
    ])
    const grantedActivity = await widgetRows<ActivityRows["rows"][number]>(granted, "recent_activity")
    expect(grantedActivity.find((r) => r.number === "INV-000001")).toMatchObject({
      amount: "1100",
      currency: org.defaultCurrency,
    })
    const grantedAttention = await widgetRows<AttentionRows["rows"][number]>(granted, "attention")
    expect(grantedAttention.find((r) => r.key === "overdue_receivables")).toMatchObject({
      count: 1,
      amount: "1100",
      currency: org.defaultCurrency,
    })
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
      // Since #1182 the money figures need the financial grant as well as the ledger read.
      { key: "read_financial:accounting" },
    ])
    const layout = expectOk(await mixed.api.get<DashboardLayout>(`${base}/layout`), 200).widgets.map((w) => w.id)
    // Reference: the old serial algorithm, run with the real checker for this member. A widget is
    // permitted when its access rule passes (mode all: every key; mode any: at least one).
    const checker = getPermissionChecker()
    const permitted = new Set<string>()
    for (const w of DASHBOARD_WIDGETS) {
      const answers: boolean[] = []
      for (const key of w.access.keys) answers.push(await checker.check({ userId: mixed.id }, key, { orgId: org.id }))
      if (w.access.mode === "all" ? answers.every(Boolean) : answers.some(Boolean)) permitted.add(w.id)
    }
    const statuses: Record<string, number> = {}
    const codes: Record<string, string | undefined> = {}
    for (const id of DASHBOARD_WIDGET_IDS) {
      const res = await mixed.api.get(`${base}/widgets/${id}`)
      statuses[id] = res.status
      codes[id] = (res.body as { code?: string } | undefined)?.code
    }
    for (const id of DASHBOARD_WIDGET_IDS) {
      if (layout.includes(id)) {
        // Listed: the reference allows it and the direct call is not a permission refusal.
        expect(permitted.has(id), `${id} listed but not permitted`).toBe(true)
        expect(statuses[id], `${id} listed but direct call refused`).not.toBe(403)
      } else if (!permitted.has(id)) {
        // Not permitted: the direct call is refused with 403.
        expect(statuses[id], `${id} hidden, direct status`).toBe(403)
      } else {
        // Permitted but not listed (module off or no handler): it must answer 404, never 200.
        expect(statuses[id], `${id} permitted but missing from layout`).toBe(404)
      }
    }
    // A listed widget that answers 404 is the handler saying its data is not available (accounting not
    // initialised in this fresh organization), not a permission refusal: 403 is the permission code.
    for (const id of layout) {
      if (statuses[id] === 404) expect(codes[id], `${id} 404 code`).toBe("DASHBOARD_WIDGET_NOT_FOUND")
    }
    expect([...layout].sort()).toEqual(
      ["attention", "cash_breakdown", "cash_on_hand", "expenses", "income", "main_chart", "net_profit", "stock_value"]
    )
    expect(layout).not.toContain("sales")
    const order = DASHBOARD_WIDGETS.map((w) => w.id).filter((id) => layout.includes(id))
    expect(layout).toEqual(order)
  })

  it("refuses the money report endpoints without the financial grant, and serves them with it (#1182)", async () => {
    // The widget layout is not the only door to a money figure. The reports the tiles read from are
    // reachable directly, so the grant has to be enforced there too (owner decision, #1206 00:16).
    const { owner, org } = await createUserWithOrganization(t.app)
    await enable(org.id, "accounting")
    await enable(org.id, "sales")
    await enable(org.id, "purchasing")
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
    const chart = await db.transaction((tx) =>
      getAccountingService().initializeChartOfAccounts(org.id, tx)
    )
    expect(chart.success).toBe(true)
    const mappings = expectOk(
      await owner.api.get<AccountMappingListResponse>(
        `/accounting/organizations/${org.id}/account-mappings`
      ),
      200
    )
    const cash = mappings.items.find((i) => i.key === "CASH")?.accountId
    expect(cash, "CASH mapping").toBeTruthy()

    const reports: { path: string; query: Record<string, string> }[] = [
      {
        path: `/accounting/organizations/${org.id}/reports/profit-and-loss`,
        query: { from: "2020-01-01", to: "2020-01-10" },
      },
      { path: `/accounting/organizations/${org.id}/reports/balance-sheet`, query: {} },
      { path: `/accounting/organizations/${org.id}/reports/trial-balance`, query: {} },
      {
        path: `/accounting/organizations/${org.id}/reports/general-ledger`,
        query: { accountId: cash! },
      },
      { path: `/salesInvoice/organizations/${org.id}/ar-reports/aging`, query: {} },
      { path: `/vendorBill/organizations/${org.id}/ap-reports/aging`, query: {} },
    ]
    const options = (q: Record<string, string>) => (Object.keys(q).length ? { query: q } : undefined)

    // A Viewer (`allow("*", "read")`) holds every read action, including `read:accounting`, so each
    // of these endpoints would otherwise answer it with the organization's money.
    const viewer = await member(org.id, [{ resource: "*", action: "read" }])
    for (const r of reports) {
      expectFailure(
        await viewer.api.get(r.path, options(r.query)),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    }

    // The same member plus the financial grant reads every one of them. The grant is the only
    // difference between the two runs, so it is what the refusals above came from.
    const reader = await member(org.id, [
      { resource: "*", action: "read" },
      { key: "read_financial:accounting" },
    ])
    for (const r of reports) {
      expectOk(await reader.api.get(r.path, options(r.query)), 200)
    }
  })
})
