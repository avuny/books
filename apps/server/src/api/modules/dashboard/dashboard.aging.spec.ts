import { describe, expect, it } from "vitest"
import { createAgingHandlers, summarizeAging } from "./dashboard.aging.js"
import type { WidgetContext } from "./dashboard.service.js"

const row = (currency: string, c: string, d1: string, over: string) => ({
  currency,
  buckets: { CURRENT: c, DAYS_1_30: d1, DAYS_31_60: "0", DAYS_61_90: "0", OVER_90: over },
  total: String(BigInt(c) + BigInt(d1) + BigInt(over)),
})
const ctx = { orgId: "o", userId: "u", currency: "EGP" } as WidgetContext
const rows = [row("EGP", "100", "50", "10"), row("EGP", "0", "5", "0"), row("USD", "999", "0", "0")]

describe("aging widgets", () => {
  it("sums the organization currency only and lists the others (AC14)", () => {
    expect(summarizeAging(rows, "EGP")).toMatchObject({
      total: "165",
      overdue: "65",
      partyCount: 2,
      otherCurrencies: ["USD"],
      otherCurrencyRows: 1,
      buckets: { CURRENT: "100", DAYS_1_30: "55", OVER_90: "10" },
    })
  })
  it("an organization with only foreign rows shows 0, not the foreign total", () => {
    expect(summarizeAging([row("USD", "5", "0", "0")], "EGP")).toMatchObject({
      total: "0",
      partyCount: 0,
      otherCurrencies: ["USD"],
    })
  })
  it("handlers use the report as of today and the caller as actor", async () => {
    let actor = ""
    const h = createAgingHandlers({
      receivables: async (u) => ((actor = u), { asOf: "2026-11-29", rows }),
      payables: async () => null,
    })
    const ok = (await h.receivables(ctx)) as { success: true; data: Record<string, unknown> }
    expect(actor).toBe("u")
    expect(ok.data).toMatchObject({ asOf: "2026-11-29", total: "165", currency: "EGP" })
    expect(await h.payables(ctx)).toMatchObject({ success: false, error: "DASHBOARD_WIDGET_NOT_FOUND" })
  })
})
