import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationEntitlements,
  organizationModules,
  salesInvoices,
  salesOrders,
} from "@avuny/db"
import { eq } from "drizzle-orm"
import { backfillDefaultPlan } from "../../plan.seed.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Two organizations with data (TEST-PLAN AC8). Organization A has a posted invoice, organization B
 * has none. B must see zero, never A's number, and B's user must not read A's dashboard.
 * New dashboard coverage, separate from the sales suites.
 */
describe("dashboard organization isolation (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  /**
   * An organization created while the global default-plan flag is cleared comes out with no plan and
   * no modules, and nothing repairs it afterwards. `entitlements.default-plan.int.test.ts` clears
   * that flag for exactly one organization (#1039) and restores it in a `finally`, so the window is
   * small but real, and it is what made this file fail once the shard plan put the two tests in the
   * same shard (#708). Restore the flag and retry rather than assert on an organization the other
   * test happened to catch.
   */
  async function orgWithDefaultPlan() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const created = await createUserWithOrganization(t.app)
      const [snapshot] = await db
        .select({ orgId: organizationEntitlements.orgId })
        .from(organizationEntitlements)
        .where(eq(organizationEntitlements.orgId, created.org.id))
      if (snapshot) return created
      await backfillDefaultPlan(db)
    }
    throw new Error(
      "could not create an organization with a default plan; the default-plan flag stayed cleared"
    )
  }

  async function enableSales(orgId: string) {
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId, key: "module.sales", kind: "module", value: true, reason: "dashboard test" })
    await db.insert(organizationModules).values({ orgId, moduleKey: "module.sales", enabled: true })
    await recomputeEntitlements(db, orgId, { cause: "dashboard_test" })
  }

  it("keeps each organization's numbers apart and blocks cross-organization reads", async () => {
    const a = await orgWithDefaultPlan()
    const b = await orgWithDefaultPlan()
    await enableSales(a.org.id)
    await enableSales(b.org.id)

    const party = expectOk(
      await a.owner.api.post<{ id: string }>(`/party/organizations/${a.org.id}/parties`, {
        json: { partyType: "ORGANIZATION", displayName: "Isolation Customer", legalName: "Isolation Customer Ltd", roles: ["CUSTOMER"] },
      }),
      201
    )
    const [order] = await db
      .insert(salesOrders)
      .values({ orgId: a.org.id, number: "SO-000001", partyId: party.id, orderDate: "2020-02-01", currency: a.org.defaultCurrency })
      .returning()
    await db.insert(salesInvoices).values({
      orgId: a.org.id,
      number: "INV-000001",
      salesOrderId: order!.id,
      partyId: party.id,
      invoiceDate: "2020-02-03",
      dueDate: "2020-02-03",
      currency: a.org.defaultCurrency,
      subtotalAmount: 12345,
      taxAmount: 0,
      totalAmount: 12345,
      status: "POSTED",
    })

    const query = { range: "custom", from: "2020-02-01", to: "2020-02-10", compare: "false" }
    const aRes = expectOk(
      await a.owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${a.org.id}/widgets/sales`, { query }),
      200
    )
    expect((aRes.data as Record<string, unknown>).value).toBe("12345")

    const bRes = expectOk(
      await b.owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${b.org.id}/widgets/sales`, { query }),
      200
    )
    expect((bRes.data as Record<string, unknown>).value).toBe("0")

    const cross = await b.owner.api.get(`/dashboard/organizations/${a.org.id}/widgets/sales`, { query })
    expect([403, 404]).toContain(cross.status)
  })
})
