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
 * Numbers against source rows on a real database (TEST-PLAN AC4, AC11, AC14 for the sales widget).
 * Posted invoices in the organization currency are summed ex tax, drafts and reversed ones are out,
 * other currencies are counted and never added. Fixed dates in 2020 make the period and the
 * comparison period deterministic. New dashboard coverage, separate from the sales suites.
 * Invoices are inserted directly: the order and posting flow is covered by the sales modules.
 */
describe("dashboard sales widget numbers (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it("sums posted invoices ex tax, skips draft and reversed, counts other currencies, compares with the period before", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId: org.id, key: "module.sales", kind: "module", value: true, reason: "dashboard test" })
    await db.insert(organizationModules).values({ orgId: org.id, moduleKey: "module.sales", enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })

    const party = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { partyType: "ORGANIZATION", displayName: "Numbers Customer", legalName: "Numbers Customer Ltd", roles: ["CUSTOMER"] },
      }),
      201
    )
    const [order] = await db
      .insert(salesOrders)
      .values({ orgId: org.id, number: "SO-000001", partyId: party.id, orderDate: "2020-01-01", currency: org.defaultCurrency })
      .returning()

    let seq = 0
    const invoice = (o: {
      date: string
      subtotal: number
      tax?: number
      status?: "DRAFT" | "POSTED" | "REVERSED"
      currency?: string
    }) => {
      seq += 1
      const tax = o.tax ?? 0
      return {
        orgId: org.id,
        number: `INV-${String(seq).padStart(6, "0")}`,
        salesOrderId: order!.id,
        partyId: party.id,
        invoiceDate: o.date,
        dueDate: o.date,
        currency: o.currency ?? org.defaultCurrency,
        subtotalAmount: o.subtotal,
        taxAmount: tax,
        totalAmount: o.subtotal + tax,
        status: o.status ?? "POSTED",
      }
    }
    await db.insert(salesInvoices).values([
      // Period 2020-01-01 to 2020-01-10 (10 days).
      invoice({ date: "2020-01-02", subtotal: 10000, tax: 1400 }),
      invoice({ date: "2020-01-10", subtotal: 5000 }),
      invoice({ date: "2020-01-05", subtotal: 3000, status: "DRAFT" }),
      invoice({ date: "2020-01-06", subtotal: 2000, status: "REVERSED" }),
      invoice({ date: "2020-01-07", subtotal: 7000, currency: org.defaultCurrency === "EUR" ? "USD" : "EUR" }),
      invoice({ date: "2020-01-11", subtotal: 9999 }), // one day after the period
      // Previous period 2019-12-22 to 2019-12-31.
      invoice({ date: "2019-12-25", subtotal: 6000 }),
      invoice({ date: "2019-12-21", subtotal: 9999 }), // one day before it
    ])

    const res = expectOk(
      await owner.api.get<DashboardWidgetResponse>(
        `/dashboard/organizations/${org.id}/widgets/sales`,
        { query: { range: "custom", from: "2020-01-01", to: "2020-01-10", compare: "true" } }
      ),
      200
    )
    const d = res.data as Record<string, unknown>
    expect(d.currency).toBe(org.defaultCurrency)
    expect(d.value).toBe("15000") // 10000 + 5000, tax excluded
    expect(d.previous).toBe("6000")
    expect(d.changeBp).toBe("15000") // (15000 - 6000) / 6000 = +150.00 percent = 15000 bp
    expect(d.otherCurrencyCount).toBe(1) // the EUR (or USD) invoice, counted and not added

    const noCompare = expectOk(
      await owner.api.get<DashboardWidgetResponse>(
        `/dashboard/organizations/${org.id}/widgets/sales`,
        { query: { range: "custom", from: "2020-01-01", to: "2020-01-10", compare: "false" } }
      ),
      200
    )
    const n = noCompare.data as Record<string, unknown>
    expect(n.value).toBe("15000")
    expect(n.previous).toBeNull()
    expect(n.changeBp).toBeNull()
  })
})
