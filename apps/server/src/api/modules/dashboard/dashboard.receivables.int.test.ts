import { beforeAll, describe, expect, it } from "vitest"
import type { ArAgingResponse, DashboardWidgetResponse } from "@avuny/contracts"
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
 * TEST-PLAN AC4 and AC14 for receivables on a real database: the card total equals the AR aging report
 * in the organization currency, a second currency is counted and never added, drafts and reversed
 * invoices are out, and the attention list reports the overdue amount and the draft count.
 */
describe("dashboard receivables against AR aging (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it("matches AR aging, separates currencies and counts drafts", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId: org.id, key: "module.sales", kind: "module", value: true, reason: "dashboard test" })
    await db.insert(organizationModules).values({ orgId: org.id, moduleKey: "module.sales", enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })

    const party = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { partyType: "ORGANIZATION", displayName: "Aging Customer", legalName: "Aging Customer Ltd", roles: ["CUSTOMER"] },
      }),
      201
    )
    const [order] = await db
      .insert(salesOrders)
      .values({ orgId: org.id, number: "SO-000001", partyId: party.id, orderDate: "2020-01-01", currency: org.defaultCurrency })
      .returning()
    const foreign = org.defaultCurrency === "EUR" ? "USD" : "EUR"
    let seq = 0
    const invoice = (o: { date: string; subtotal: number; tax?: number; status?: "DRAFT" | "POSTED" | "REVERSED"; currency?: string }) => {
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
      invoice({ date: "2020-01-01", subtotal: 10000, tax: 1400 }),
      invoice({ date: "2020-01-02", subtotal: 2000 }),
      invoice({ date: "2020-01-03", subtotal: 7000, currency: foreign }),
      invoice({ date: "2020-01-04", subtotal: 3000, status: "DRAFT" }),
      invoice({ date: "2020-01-05", subtotal: 4000, status: "REVERSED" }),
    ])

    const widget = async (id: string) =>
      expectOk(
        await owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${org.id}/widgets/${id}`),
        200
      )
    const report = expectOk(
      await owner.api.get<ArAgingResponse>(`/salesInvoice/organizations/${org.id}/ar-reports/aging`),
      200
    )
    const own = report.rows.filter((r) => r.currency === org.defaultCurrency)
    const total = own.reduce((sum, r) => sum + BigInt(r.total), 0n).toString()
    expect(total).toBe("13400") // AR includes tax

    const receivables = await widget("receivables")
    expect(receivables.scope).toBe("organization")
    expect(receivables.data).toMatchObject({
      total,
      overdue: total,
      currency: org.defaultCurrency,
      asOf: report.asOf,
      otherCurrencies: [foreign],
      otherCurrencyRows: 1,
      partyCount: 1,
    })
    const buckets = Object.fromEntries(
      Object.keys(own[0]!.buckets).map((k) => [
        k,
        own.reduce((sum, r) => sum + BigInt(r.buckets[k as keyof typeof r.buckets]), 0n).toString(),
      ])
    )
    expect(receivables.data.buckets).toEqual(buckets)

    const attention = await widget("attention")
    expect(attention.data.rows).toEqual(
      expect.arrayContaining([
        { key: "draft_sales_invoices", count: 1 },
        { key: "overdue_receivables", count: 1, amount: total, currency: org.defaultCurrency },
      ])
    )
  })
})
