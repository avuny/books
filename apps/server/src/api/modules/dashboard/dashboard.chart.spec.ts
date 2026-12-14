import { describe, expect, it } from "vitest"
import {
  createChartHandlers,
  monthBuckets,
  type DashboardChartDocuments,
} from "./dashboard.chart.js"
import type { DashboardAccounting } from "./dashboard.money.js"
import type { WidgetContext } from "./dashboard.service.js"

describe("monthBuckets", () => {
  it("clips the first and last month to the period", () => {
    const { buckets, truncated } = monthBuckets({ from: "2026-09-15", to: "2026-11-10" })
    expect(buckets).toEqual([
      { month: "2026-09", from: "2026-09-15", to: "2026-09-30" },
      { month: "2026-10", from: "2026-10-01", to: "2026-10-31" },
      { month: "2026-11", from: "2026-11-01", to: "2026-11-10" },
    ])
    expect(truncated).toBe(false)
  })
  it("keeps the newest 12 months of a longer range and says so", () => {
    const { buckets, truncated } = monthBuckets({ from: "2025-01-01", to: "2026-12-31" })
    expect(buckets).toHaveLength(12)
    expect(buckets[0]!.month).toBe("2026-01")
    expect(truncated).toBe(true)
  })
})

const asked: string[] = []
const accounting = {
  profitAndLoss: async (_o: string, p: { from: string }) => {
    asked.push("pl")
    return {
      netRevenue: p.from.startsWith("2026-10") ? "500" : "100",
      totalCostOfGoodsSold: "30",
      totalOperatingExpenses: "20",
      netProfit: "0",
    }
  },
} as unknown as DashboardAccounting
const documents: DashboardChartDocuments = {
  invoicesByMonth: async () => {
    asked.push("inv")
    return { byMonth: new Map([["2026-10", 700n]]), otherCurrencyCount: 1 }
  },
  billsByMonth: async () => {
    asked.push("bill")
    return { byMonth: new Map(), otherCurrencyCount: 0 }
  },
}
const h = createChartHandlers({ accounting, documents })

const ctx = (granted: string[], modules: WidgetContext["modules"]): WidgetContext => ({
  orgId: "o",
  userId: "u",
  range: { preset: "custom", from: "2026-10-01", to: "2026-11-29" },
  period: { from: "2026-10-01", to: "2026-11-29" },
  previous: null,
  today: "2026-11-29",
  currency: "EGP",
  compare: false,
  granted: granted as never,
  modules,
})
const on = { accounting: "enabled", sales: "enabled", purchasing: "enabled" } as WidgetContext["modules"]
const data = async (c: WidgetContext) =>
  ((await h.main_chart(c)) as { success: true; data: { series: { key: string; basis: string; points: { month: string; value: string }[]; otherCurrencyCount: number }[] } }).data

describe("main chart (W7)", () => {
  it("uses ledger series with read:accounting and never touches documents", async () => {
    asked.length = 0
    const d = await data(ctx(["read:accounting", "read:sales-invoice"], on))
    expect(d.series.map((s) => s.key)).toEqual(["income", "expenses"])
    expect(d.series[0]!.points).toEqual([
      { month: "2026-10", value: "500" },
      { month: "2026-11", value: "100" },
    ])
    expect(d.series[1]!.points[0]!.value).toBe("50")
    expect(asked).not.toContain("inv")
  })
  it("a sales only caller gets only the sales series, no ledger call", async () => {
    asked.length = 0
    const d = await data(ctx(["read:sales-invoice"], on))
    expect(d.series.map((s) => s.key)).toEqual(["sales"])
    expect(d.series[0]).toMatchObject({ basis: "documents", otherCurrencyCount: 1 })
    expect(d.series[0]!.points).toEqual([
      { month: "2026-10", value: "700" },
      { month: "2026-11", value: "0" },
    ])
    expect(asked).toEqual(["inv"])
  })
  it("leaves out purchases when purchasing is not enabled", async () => {
    asked.length = 0
    const d = await data(
      ctx(["read:sales-invoice", "read:vendor-bill"], { sales: "enabled", purchasing: "disabled" } as never)
    )
    expect(d.series.map((s) => s.key)).toEqual(["sales"])
    expect(asked).not.toContain("bill")
  })
  it("returns no series without the module map", async () => {
    expect((await data(ctx(["read:accounting"], undefined))).series).toEqual([])
  })
})
