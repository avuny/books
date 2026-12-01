import { beforeAll, describe, expect, it } from "vitest"
import type { ApAgingResponse, DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
  vendorBills,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/** Disposable DB source fixtures, not a bill-posting workflow test. CI timings are not production p95. */
describe(
  "dashboard AP and document chart performance",
  { timeout: 300_000 },
  () => {
    let t: TestApp
    beforeAll(async () => {
      t = await createTestApp()
    })
    it("measures AP aging, payables and the 12-month purchasing chart on 6000 bills", async () => {
      const { db } = await import("../../db.js")
      const { owner, org } = await createUserWithOrganization(t.app)
      await db.insert(organizationEntitlementOverrides).values([
        {
          orgId: org.id,
          key: "module.purchasing",
          kind: "module",
          value: true,
          reason: "dashboard perf",
        },
        {
          orgId: org.id,
          key: "module.accounting",
          kind: "module",
          value: false,
          reason: "measure document chart",
        },
      ])
      await db
        .insert(organizationModules)
        .values({
          orgId: org.id,
          moduleKey: "module.purchasing",
          enabled: true,
        })
      await recomputeEntitlements(db, org.id, { cause: "dashboard_perf" })
      const parties: string[] = []
      for (let i = 0; i < 40; i++) {
        const p = expectOk(
          await owner.api.post<{ id: string }>(
            `/party/organizations/${org.id}/parties`,
            {
              json: {
                partyType: "ORGANIZATION",
                displayName: `Perf Supplier ${i}`,
                roles: ["VENDOR"],
              },
            }
          ),
          201
        )
        parties.push(p.id)
      }
      const rows = Array.from({ length: 6000 }, (_, i) => {
        const date = new Date(Date.UTC(2020, i % 12, 1))
          .toISOString()
          .slice(0, 10)
        return {
          orgId: org.id,
          partyId: parties[i % 40]!,
          number: `BILL-${String(i + 1).padStart(6, "0")}`,
          invoiceDate: date,
          dueDate: date,
          currency: org.defaultCurrency,
          subtotalAmount: 10000 + (i % 97),
          taxAmount: 1400,
          totalAmount: 11400 + (i % 97),
          status: "POSTED" as const,
        }
      })
      for (let i = 0; i < rows.length; i += 500)
        await db.insert(vendorBills).values(rows.slice(i, i + 500))
      const base = `/dashboard/organizations/${org.id}/widgets`
      const report = async () =>
        expectOk(
          await owner.api.get<ApAgingResponse>(
            `/vendorBill/organizations/${org.id}/ap-reports/aging`
          ),
          200
        )
      const card = async () =>
        expectOk(
          await owner.api.get<DashboardWidgetResponse>(`${base}/payables`),
          200
        )
      const chart = async () =>
        expectOk(
          await owner.api.get<DashboardWidgetResponse>(`${base}/main_chart`, {
            query: {
              range: "custom",
              from: "2020-01-01",
              to: "2020-12-31",
              compare: "false",
            },
          }),
          200
        )
      for (const [label, call] of [
        ["ap-aging", report],
        ["widget payables", card],
        ["12-month document chart", chart],
      ] as const) {
        const ms: number[] = []
        for (let i = 0; i < 10; i++) {
          const start = performance.now()
          await call()
          ms.push(performance.now() - start)
        }
        ms.sort((a, b) => a - b)
        console.log(
          `[dashboard-perf] ${JSON.stringify({ label, bills: 6000, suppliers: 40, calls: 10, p50: Math.round(ms[5]!), p95: Math.round(ms[9]!) })}`
        )
        expect(ms[9]!, `${label} CI p95 ms`).toBeLessThan(5000)
      }
      const expectedTotal = rows
        .reduce((sum, r) => sum + BigInt(r.totalAmount), 0n)
        .toString()
      const aging = await report()
      expect(
        aging.rows.reduce((sum, r) => sum + BigInt(r.total), 0n).toString()
      ).toBe(expectedTotal)
      expect((await card()).data).toMatchObject({
        total: expectedTotal,
        partyCount: 40,
      })
      const data = (await chart()).data as {
        series: {
          key: string
          basis: string
          points: { month: string; value: string }[]
        }[]
      }
      expect(data.series).toHaveLength(1)
      const series = data.series[0]!
      expect(series).toMatchObject({ key: "purchases", basis: "documents" })
      expect(series.points).toHaveLength(12)
      expect(
        series.points.reduce((sum, p) => sum + BigInt(p.value), 0n).toString()
      ).toBe(
        rows.reduce((sum, r) => sum + BigInt(r.subtotalAmount), 0n).toString()
      )
    })
  }
)
