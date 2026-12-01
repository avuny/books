import { beforeAll, describe, expect, it } from "vitest"
import type {
  AccountMappingListResponse,
  DashboardWidgetResponse,
  JournalEntryDto,
  ProfitAndLossResponse,
  TrialBalanceResponse,
} from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  accountingPeriods,
  organizationEntitlementOverrides,
  organizationModules,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"
import { getAccountingService } from "../accounting/deps.js"

/**
 * TEST-PLAN AC4 on a real database: each ledger widget equals its source report for the same range
 * (profit and loss, trial balance). Entries are real journal entries created and posted through the
 * accounting API; a draft entry and an entry outside the range must not move any number.
 */
describe("dashboard ledger widgets against the reports (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it("income, expenses, net profit, cash on hand and the cash breakdown equal the reports", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId: org.id, key: "module.accounting", kind: "module", value: true, reason: "dashboard test" })
      .onConflictDoNothing()
    await db
      .insert(organizationModules)
      .values({ orgId: org.id, moduleKey: "module.accounting", enabled: true })
      .onConflictDoNothing()
    await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
    const chart = await db.transaction((tx) => getAccountingService().initializeChartOfAccounts(org.id, tx))
    expect(chart.success).toBe(true)

    const maps = expectOk(
      await owner.api.get<AccountMappingListResponse>(`/accounting/organizations/${org.id}/account-mappings`),
      200
    )
    const account = (key: string) => {
      const m = maps.items.find((i) => i.key === key)
      expect(m, `mapping ${key}`).toBeTruthy()
      return m!.accountId
    }
    const cash = account("CASH")
    const bank = account("BANK")
    const revenue = account("SALES_REVENUE")
    const cogs = account("COST_OF_GOODS_SOLD")

    const entry = async (date: string, lines: { accountId: string; debit?: string; credit?: string }[], post = true) => {
      const created = expectOk(
        await owner.api.post<JournalEntryDto>(`/accounting/organizations/${org.id}/journal-entries`, {
          json: { date, description: "dashboard ledger test", lines },
        }),
        201
      )
      if (post) {
        expectOk(
          await owner.api.post(`/accounting/organizations/${org.id}/journal-entries/${created.id}/post`, { json: {} }),
          200
        )
      }
    }
    // Period 2020-01-01 to 2020-01-10.
    await entry("2020-01-02", [{ accountId: cash, debit: "50000" }, { accountId: revenue, credit: "50000" }])
    await entry("2020-01-03", [{ accountId: bank, debit: "30000" }, { accountId: revenue, credit: "30000" }])
    await entry("2020-01-05", [{ accountId: cogs, debit: "12000" }, { accountId: cash, credit: "12000" }])
    // Draft in the period: not posted, so nothing moves.
    await entry("2020-01-06", [{ accountId: cash, debit: "99999" }, { accountId: revenue, credit: "99999" }], false)
    // Previous period 2019-12-22 to 2019-12-31.
    await entry("2019-12-25", [{ accountId: cash, debit: "20000" }, { accountId: revenue, credit: "20000" }])
    // After the range: counts in neither period.
    await entry("2020-01-20", [{ accountId: cash, debit: "7777" }, { accountId: revenue, credit: "7777" }])

    const query = { range: "custom", from: "2020-01-01", to: "2020-01-10", compare: "true" }
    const widget = async (id: string) =>
      expectOk(
        await owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${org.id}/widgets/${id}`, { query }),
        200
      )
    const pl = async (from: string, to: string) =>
      expectOk(
        await owner.api.get<ProfitAndLossResponse>(`/accounting/organizations/${org.id}/reports/profit-and-loss`, {
          query: { from, to },
        }),
        200
      )
    const tb = async (asOf: string) =>
      expectOk(
        await owner.api.get<TrialBalanceResponse>(`/accounting/organizations/${org.id}/reports/trial-balance`, {
          query: { asOf },
        }),
        200
      )
    const cur = await pl("2020-01-01", "2020-01-10")
    const prev = await pl("2019-12-22", "2019-12-31")
    expect(cur.netRevenue).toBe("80000")
    expect(cur.totalCostOfGoodsSold).toBe("12000")

    const income = (await widget("income")).data as Record<string, unknown>
    expect(income.value).toBe(cur.netRevenue)
    expect(income.previous).toBe(prev.netRevenue)

    const expenses = (await widget("expenses")).data as Record<string, unknown>
    const spend = (p: ProfitAndLossResponse) => (BigInt(p.totalCostOfGoodsSold) + BigInt(p.totalOperatingExpenses)).toString()
    expect(expenses.value).toBe(spend(cur))
    expect(expenses.previous).toBe(spend(prev))

    const net = (await widget("net_profit")).data as Record<string, unknown>
    expect(net.value).toBe(cur.netProfit)
    expect(net.previous).toBe(prev.netProfit)
    expect(net.value).toBe("68000")

    // Cash and bank balances from the trial balance (debit minus credit) at the end of each period.
    const balance = (r: TrialBalanceResponse, accountId: string) => {
      const row = r.rows.find((x) => x.accountId === accountId)
      return row ? BigInt(row.debit) - BigInt(row.credit) : 0n
    }
    const tbNow = await tb("2020-01-10")
    const tbPrev = await tb("2019-12-31")
    const cashNow = balance(tbNow, cash) + balance(tbNow, bank)
    const cashPrev = balance(tbPrev, cash) + balance(tbPrev, bank)
    expect(cashNow).toBe(88000n) // 20000 (before the range) + 50000 + 30000 - 12000; the draft and the later entry excluded
    expect(cashPrev).toBe(20000n)
    const onHand = (await widget("cash_on_hand")).data as Record<string, unknown>
    expect(onHand.value).toBe(cashNow.toString())
    expect(onHand.previous).toBe(cashPrev.toString())

    const breakdown = (await widget("cash_breakdown")).data as { total: string; accounts: { accountId: string; balance: string }[] }
    expect(breakdown.total).toBe(cashNow.toString())
    expect(breakdown.accounts.find((a) => a.accountId === cash)?.balance).toBe(balance(tbNow, cash).toString())
    expect(breakdown.accounts.find((a) => a.accountId === bank)?.balance).toBe(balance(tbNow, bank).toString())

    // W7 main chart (ledger basis): one point per calendar month, each equal to that month's P&L.
    const mainChartRes = expectOk(
      await owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${org.id}/widgets/main_chart`, {
        query: { range: "custom", from: "2019-12-01", to: "2020-01-31", compare: "false" },
      }),
      200
    )
    const mainChart = mainChartRes.data as { series: { key: string; basis: string; points: { month: string; value: string }[] }[]; truncated: boolean }
    expect(mainChart.truncated).toBe(false)
    const dec = await pl("2019-12-01", "2019-12-31")
    const jan = await pl("2020-01-01", "2020-01-31")
    const incomeSeries = mainChart.series.find((x) => x.key === "income")!
    const expenseSeries = mainChart.series.find((x) => x.key === "expenses")!
    expect(incomeSeries.basis).toBe("ledger")
    expect(incomeSeries.points).toEqual([
      { month: "2019-12", value: dec.netRevenue },
      { month: "2020-01", value: jan.netRevenue },
    ])
    expect(incomeSeries.points[0]!.value).toBe("20000")
    expect(incomeSeries.points[1]!.value).toBe("87777") // 50000 + 30000 + 7777, the draft excluded
    expect(expenseSeries.points.map((x) => x.value)).toEqual(["0", "12000"])

    // Clip month edges to the requested dates, rather than including the full month.
    const clipped = expectOk(
      await owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${org.id}/widgets/main_chart`, {
        query: { range: "custom", from: "2019-12-26", to: "2020-01-10", compare: "false" },
      }), 200
    ).data as typeof mainChart
    expect(clipped.series.find((x) => x.key === "income")!.points).toEqual([
      { month: "2019-12", value: "0" }, { month: "2020-01", value: "80000" },
    ])
    expect(clipped.series.find((x) => x.key === "expenses")!.points.map((x) => x.value)).toEqual(["0", "12000"])

    // Twelve real P&L reads per call. Sparse ledger fixture: this measures fan-out overhead,
    // not large-ledger throughput or production Worker limits.
    const timings: number[] = []
    for (let i = 0; i < 10; i++) {
      const started = performance.now()
      const result = expectOk(
        await owner.api.get<DashboardWidgetResponse>(`/dashboard/organizations/${org.id}/widgets/main_chart`, {
          query: { range: "custom", from: "2020-01-01", to: "2020-12-31", compare: "false" },
        }), 200
      ).data as typeof mainChart
      timings.push(performance.now() - started)
      expect(result.series).toHaveLength(2)
      expect(result.series.every((x) => x.basis === "ledger" && x.points.length === 12)).toBe(true)
      expect(result.series.find((x) => x.key === "income")!.points[0]!.value).toBe("87777")
    }
    timings.sort((a, b) => a - b)
    console.log(`[dashboard-perf] ${JSON.stringify({ label: "12-month ledger chart (sparse ledger)", calls: 10, p50: Math.round(timings[5]!), p95: Math.round(timings[9]!) })}`)
    expect(timings[9]!, "sparse ledger chart CI p95 ms").toBeLessThan(5000)

    // W11: an accounting period still OPEN after its end date is listed; a CLOSED one is not.
    await db.insert(accountingPeriods).values([
      { orgId: org.id, name: "Dec 2019", startDate: "2019-12-01", endDate: "2019-12-31", status: "OPEN" },
      { orgId: org.id, name: "Nov 2019", startDate: "2019-11-01", endDate: "2019-11-30", status: "CLOSED", closedAt: new Date() },
    ])
    const attention = (await widget("attention")).data as { rows: { key: string; count: number }[] }
    expect(attention.rows).toEqual(expect.arrayContaining([expect.objectContaining({ key: "open_accounting_periods", count: 1 })]))
  })
})
