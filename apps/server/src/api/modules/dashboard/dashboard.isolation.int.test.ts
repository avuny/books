import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
  salesInvoices,
  salesOrders,
} from "@avuny/db"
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

  async function enableSales(orgId: string) {
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId, key: "module.sales", kind: "module", value: true, reason: "dashboard test" })
    await db.insert(organizationModules).values({ orgId, moduleKey: "module.sales", enabled: true })
    await recomputeEntitlements(db, orgId, { cause: "dashboard_test" })
  }

  it("keeps each organization's numbers apart and blocks cross-organization reads", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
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
