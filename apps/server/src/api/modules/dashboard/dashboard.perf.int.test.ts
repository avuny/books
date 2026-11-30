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
 * Phase 5 measurement (dashboard SPEC 10): AR aging and the dashboard widgets that call it load every
 * posted invoice, so time them on a large organization. 6,000 posted invoices over 40 customers, 10 calls
 * each. The p95 is printed in the CI log. The budget below is a regression guard on a CI runner with a
 * remote test database, NOT a production p95 claim.
 */
const INVOICES = 6000
const CUSTOMERS = 40
const CALLS = 10
const BUDGET_MS = 5000

const p95 = (ms: number[]) => [...ms].sort((a, b) => a - b)[Math.ceil(ms.length * 0.95) - 1]!

describe("dashboard receivables on a large organization (performance)", { timeout: 300_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it(`answers AR aging and the receivables, attention and sales widgets within budget with ${INVOICES} invoices`, async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId: org.id, key: "module.sales", kind: "module", value: true, reason: "dashboard perf" })
    await db.insert(organizationModules).values({ orgId: org.id, moduleKey: "module.sales", enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "dashboard_perf" })

    const parties: string[] = []
    for (let i = 0; i < CUSTOMERS; i++) {
      const p = expectOk(
        await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
          json: { partyType: "ORGANIZATION", displayName: `Perf Customer ${i}`, legalName: `Perf Customer ${i} Ltd`, roles: ["CUSTOMER"] },
        }),
        201
      )
      parties.push(p.id)
    }
    const [order] = await db
      .insert(salesOrders)
      .values({ orgId: org.id, number: "SO-000001", partyId: parties[0]!, orderDate: "2020-01-01", currency: org.defaultCurrency })
      .returning()

    const day = (n: number) => new Date(Date.UTC(2020, 0, 1 + n)).toISOString().slice(0, 10)
    const rows = Array.from({ length: INVOICES }, (_, i) => ({
      orgId: org.id,
      number: `INV-${String(i + 1).padStart(6, "0")}`,
      salesOrderId: order!.id,
      partyId: parties[i % CUSTOMERS]!,
      invoiceDate: day(i % 900),
      dueDate: day((i % 900) + 30),
      currency: org.defaultCurrency,
      subtotalAmount: 10000 + (i % 97),
      taxAmount: 1400,
      totalAmount: 11400 + (i % 97),
      status: "POSTED" as const,
    }))
    for (let i = 0; i < rows.length; i += 500) await db.insert(salesInvoices).values(rows.slice(i, i + 500))

    const timed = async (label: string, call: () => Promise<unknown>) => {
      const ms: number[] = []
      for (let i = 0; i < CALLS; i++) {
        const start = performance.now()
        await call()
        ms.push(performance.now() - start)
      }
      const result = { label, p50: Math.round([...ms].sort((a, b) => a - b)[Math.floor(CALLS / 2)]!), p95: Math.round(p95(ms)), max: Math.round(Math.max(...ms)) }
      console.log(`[dashboard-perf] ${JSON.stringify({ invoices: INVOICES, calls: CALLS, ...result })}`)
      return result
    }
    const widget = (id: string) => async () =>
      expectOk(await owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${org.id}/widgets/${id}`), 200)

    const results = [
      await timed("ar-aging", async () =>
        expectOk(await owner.api.get<ArAgingResponse>(`/salesInvoice/organizations/${org.id}/ar-reports/aging`), 200)
      ),
      await timed("widget receivables", widget("receivables")),
      await timed("widget attention", widget("attention")),
      await timed("widget sales", widget("sales")),
    ]
    for (const r of results) expect(r.p95, `${r.label} p95 ms`).toBeLessThan(BUDGET_MS)

    // Correctness on the large set: the card total equals the report total.
    const report = expectOk(await owner.api.get<ArAgingResponse>(`/salesInvoice/organizations/${org.id}/ar-reports/aging`), 200)
    const total = report.rows.reduce((s, r) => s + BigInt(r.total), 0n).toString()
    const card = await widget("receivables")()
    expect((card.data as { total: string }).total).toBe(total)
  })
})
