import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse, ApAgingResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { insertDashboardBills } from "../../test-support/dashboard-bills.js"

/** New dashboard real-row coverage. Vendor-bill lifecycle tests remain separate. */
describe(
  "dashboard payables, attention and activity (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    beforeAll(async () => {
      t = await createTestApp()
    })

    it("matches AP aging, separates currencies, counts drafts, and lists posted bills only", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      const { db } = await import("../../db.js")
      await db.insert(organizationEntitlementOverrides).values({
        orgId: org.id,
        key: "module.purchasing",
        kind: "module",
        value: true,
        reason: "dashboard test",
      })
      await db
        .insert(organizationModules)
        .values({
          orgId: org.id,
          moduleKey: "module.purchasing",
          enabled: true,
        })
      await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
      const supplier = expectOk(
        await owner.api.post<{ id: string }>(
          `/party/organizations/${org.id}/parties`,
          {
            json: {
              partyType: "ORGANIZATION",
              displayName: "Dashboard Aging Supplier",
              legalName: "Dashboard Aging Supplier Ltd",
              roles: ["VENDOR"],
            },
          }
        ),
        201
      )
      const foreign = org.defaultCurrency === "EUR" ? "USD" : "EUR"
      await insertDashboardBills(org.id, supplier.id, org.defaultCurrency, [
        { date: "2020-01-01", subtotal: 10000, tax: 1400 },
        { date: "2020-01-02", subtotal: 2000 },
        { date: "2020-01-03", subtotal: 7000, currency: foreign },
        { date: "2020-01-04", subtotal: 3000, status: "DRAFT" },
        { date: "2020-01-05", subtotal: 4000, status: "REVERSED" },
      ])
      const widget = async (id: string) =>
        expectOk(
          await owner.api.get<DashboardWidgetResponse>(
            `/dashboard/organizations/${org.id}/widgets/${id}`
          ),
          200
        )
      const report = expectOk(
        await owner.api.get<ApAgingResponse>(
          `/vendor-bill/organizations/${org.id}/ap-reports/aging`
        ),
        200
      )
      const ownRows = report.rows.filter(
        (r) => r.currency === org.defaultCurrency
      )
      const total = ownRows
        .reduce((sum, r) => sum + BigInt(r.total), 0n)
        .toString()
      const payables = await widget("payables")
      expect(payables.scope).toBe("organization")
      expect(total).toBe("13400") // AP includes tax, unlike the purchases ex-tax widget.
      expect(payables.data).toMatchObject({
        total,
        overdue: total,
        currency: org.defaultCurrency,
        asOf: report.asOf,
        otherCurrencies: [foreign],
        otherCurrencyRows: 1,
        partyCount: 1,
      })
      const buckets = Object.fromEntries(
        Object.keys(ownRows[0]!.buckets).map((k) => [
          k,
          ownRows
            .reduce(
              (sum, r) => sum + BigInt(r.buckets[k as keyof typeof r.buckets]),
              0n
            )
            .toString(),
        ])
      )
      expect(payables.data.buckets).toEqual(buckets)
      const attention = await widget("attention")
      expect(attention.data.rows).toEqual(
        expect.arrayContaining([
          { key: "draft_vendor_bills", count: 1 },
          {
            key: "overdue_payables",
            count: 1,
            amount: total,
            currency: org.defaultCurrency,
          },
        ])
      )
      const activity = await widget("recent_activity")
      const rows = activity.data.rows as {
        type: string
        number: string
        amount: string
        currency: string
      }[]
      const bills = rows.filter((r) => r.type === "vendor_bill")
      expect(bills.map((r) => r.number).sort()).toEqual([
        "BILL-000001",
        "BILL-000002",
        "BILL-000003",
      ])
      expect(bills.find((r) => r.number === "BILL-000001")).toMatchObject({
        amount: "11400",
        currency: org.defaultCurrency,
      })
      expect(bills.find((r) => r.number === "BILL-000003")).toMatchObject({
        amount: "7000",
        currency: foreign,
      })
    })
  }
)
