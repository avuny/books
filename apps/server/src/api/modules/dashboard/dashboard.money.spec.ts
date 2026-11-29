import { describe, expect, it } from "vitest"
import { createMoneyHandlers, type DashboardAccounting } from "./dashboard.money.js"
import {
  changeBp,
  previousPeriod,
  resolvePeriod,
  validateRange,
} from "./dashboard.range.js"
import type { WidgetContext } from "./dashboard.service.js"

const ctx = (over: Partial<WidgetContext> = {}): WidgetContext => ({
  orgId: "o",
  userId: "u",
  range: { preset: "this_month" },
  period: { from: "2026-11-01", to: "2026-11-29" },
  previous: { from: "2026-10-03", to: "2026-10-31" },
  today: "2026-11-29",
  currency: "EGP",
  compare: true,
  granted: [],
  ...over,
})

const pl = (net: string, cogs: string, opex: string, profit: string) => ({
  netRevenue: net,
  totalCostOfGoodsSold: cogs,
  totalOperatingExpenses: opex,
  netProfit: profit,
})

function fake(over: Partial<DashboardAccounting> = {}): DashboardAccounting {
  return {
    profitAndLoss: async (_o, p) =>
      p.from === "2026-11-01"
        ? pl("100000", "30000", "20000", "50000")
        : pl("80000", "20000", "20000", "40000"),
    balancesAsOf: async (_o, asOf) =>
      new Map([
        ["a-cash", asOf === "2026-11-29" ? 5000n : 4000n],
        ["a-bank", asOf === "2026-11-29" ? 20000n : 0n],
        ["a-inv", 7000n],
      ]),
    mappings: async (_o, keys) => {
      const all = {
        CASH: { accountId: "a-cash", code: "1010", name: "Cash" },
        BANK: { accountId: "a-bank", code: "1020", name: "Bank" },
        INVENTORY_ASSET: { accountId: "a-inv", code: "1200", name: "Stock" },
      } as Record<string, { accountId: string; code: string; name: string }>
      return new Map(keys.flatMap((k) => (all[k] ? [[k, all[k]!] as const] : [])))
    },
    ...over,
  }
}
const data = async (r: Promise<{ success: boolean }>) => {
  const x = (await r) as { success: true; data: Record<string, unknown> }
  if (!x.success) throw new Error("failed")
  return x.data
}

describe("money widgets reuse report numbers", () => {
  const h = createMoneyHandlers(fake())
  it("income equals net revenue, with change in basis points", async () => {
    const d = await data(h.income(ctx()))
    expect(d).toMatchObject({ value: "100000", previous: "80000", changeBp: "2500", currency: "EGP" })
  })
  it("expenses add cost of goods and operating expenses", async () => {
    expect(await data(h.expenses(ctx()))).toMatchObject({ value: "50000", previous: "40000", changeBp: "2500" })
  })
  it("net profit carries margin in basis points", async () => {
    expect(await data(h.net_profit(ctx()))).toMatchObject({ value: "50000", marginBp: "5000", previousMarginBp: "5000" })
  })
  it("margin is null when income is 0", async () => {
    const z = createMoneyHandlers(fake({ profitAndLoss: async () => pl("0", "0", "500", "-500") }))
    const d = await data(z.net_profit(ctx()))
    expect(d.marginBp).toBeNull()
    expect(d.changeBp).toBe("0") // same value both periods
  })
  it("compare off returns no previous", async () => {
    const d = await data(h.income(ctx({ previous: null, compare: false })))
    expect(d).toMatchObject({ previous: null, changeBp: null })
  })
  it("cash on hand sums CASH and BANK at period end", async () => {
    expect(await data(h.cash_on_hand(ctx()))).toMatchObject({ value: "25000", previous: "4000", asOf: "2026-11-29" })
  })
  it("cash breakdown lists each mapped account", async () => {
    const d = await data(h.cash_breakdown(ctx()))
    expect(d.total).toBe("25000")
    expect(d.accounts).toHaveLength(2)
  })
  it("stock value reads INVENTORY_ASSET", async () => {
    expect(await data(h.stock_value(ctx()))).toMatchObject({ value: "7000" })
  })
  it("a missing mapping hides the widget instead of showing 0", async () => {
    const m = createMoneyHandlers(
      fake({ mappings: async (_o, keys) => new Map(keys.filter((k) => k === "CASH").map((k) => [k, { accountId: "a-cash", code: "1010", name: "Cash" }])) })
    )
    for (const w of [m.cash_on_hand, m.cash_breakdown, m.stock_value]) {
      expect(await w(ctx())).toMatchObject({ success: false, error: "DASHBOARD_WIDGET_NOT_FOUND" })
    }
  })
  it("a posted report failure hides the widget", async () => {
    const m = createMoneyHandlers(fake({ profitAndLoss: async () => null }))
    expect(await m.income(ctx())).toMatchObject({ success: false })
  })
})

describe("period and change math", () => {
  it("resolves presets in the organization date", () => {
    expect(resolvePeriod({ preset: "this_month" }, "2026-11-29")).toEqual({ from: "2026-11-01", to: "2026-11-29" })
    expect(resolvePeriod({ preset: "last_month" }, "2026-03-15")).toEqual({ from: "2026-02-01", to: "2026-02-28" })
    expect(resolvePeriod({ preset: "last_month" }, "2026-01-10")).toEqual({ from: "2025-12-01", to: "2025-12-31" })
    expect(resolvePeriod({ preset: "this_quarter" }, "2026-11-29")).toEqual({ from: "2026-10-01", to: "2026-11-29" })
    expect(resolvePeriod({ preset: "this_year" }, "2026-11-29")).toEqual({ from: "2026-01-01", to: "2026-11-29" })
    expect(resolvePeriod({ preset: "last_12_months" }, "2026-11-29")).toEqual({ from: "2025-12-01", to: "2026-11-29" })
    expect(resolvePeriod({ preset: "last_12_months" }, "2026-02-10")).toEqual({ from: "2025-03-01", to: "2026-02-10" })
  })
  it("custom range is used as given", () => {
    const r = validateRange({ range: "custom", from: "2026-01-05", to: "2026-02-05", compare: true })!
    expect(resolvePeriod(r, "2026-11-29")).toEqual({ from: "2026-01-05", to: "2026-02-05" })
  })
  it("previous period has equal length and ends the day before", () => {
    expect(previousPeriod({ from: "2026-11-01", to: "2026-11-29" })).toEqual({ from: "2026-10-03", to: "2026-10-31" })
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-01" })).toEqual({ from: "2026-02-28", to: "2026-02-28" })
  })
  it("change in basis points: integers, null for a zero base, sign kept", () => {
    expect(changeBp(120n, 100n)).toBe("2000")
    expect(changeBp(50n, 100n)).toBe("-5000")
    expect(changeBp(1n, 3n)).toBe("-6667")
    expect(changeBp(10n, 0n)).toBeNull()
    expect(changeBp(-50n, -100n)).toBe("5000") // a loss that halved is up 50%
  })
})

describe("money widgets behind the service (AC3, AC6)", () => {
  it("never reach the ledger for a caller without read:accounting", async () => {
    const { createDashboardService } = await import("./dashboard.service.js")
    let calls = 0
    const spy: DashboardAccounting = {
      profitAndLoss: async () => (calls++, null),
      balancesAsOf: async () => (calls++, null),
      mappings: async () => (calls++, new Map()),
    }
    const service = createDashboardService({
      repository: {
        isOrgMember: async () => true,
        getModuleStates: async () => ({ core: "enabled", accounting: "enabled" }) as never,
        getOrgSettings: async () => ({ currency: "EGP", timezone: "Africa/Cairo" }),
      },
      checker: { check: async () => false },
      handlers: createMoneyHandlers(spy),
    })
    for (const id of ["income", "expenses", "net_profit", "cash_on_hand", "cash_breakdown", "stock_value"])
      expect(await service.getWidget("u", "o", id, { range: "this_month", compare: true })).toMatchObject({
        success: false,
        error: "ROLE_PERMISSION_DENIED",
      })
    expect(calls).toBe(0)
    const layout = await service.getLayout("u", "o")
    expect(layout).toMatchObject({ success: true, data: { widgets: [] } })
  })
})
