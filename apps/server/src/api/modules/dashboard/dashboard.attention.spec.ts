import { describe, expect, it } from "vitest"
import {
  createAttentionHandlers,
  type AttentionKey,
  type AttentionRow,
  type DashboardAttention,
} from "./dashboard.attention.js"
import type { WidgetContext } from "./dashboard.service.js"

const asked: AttentionKey[][] = []
const attention: DashboardAttention = {
  counts: async (_o, keys, _t, caller) => {
    asked.push(keys)
    expect(caller).toEqual({ userId: "u", currency: "EGP" })
    return keys.map((key, i) => ({
      key,
      count: i === 0 ? 0 : i,
      // The real overdue counters return the outstanding total; the other rows carry no amount.
      ...(key === "overdue_receivables" || key === "overdue_payables"
        ? { amount: "40000", currency: "EGP" }
        : {}),
    }))
  },
}

const ctx = (granted: string[], modules: WidgetContext["modules"]): WidgetContext => ({
  orgId: "o",
  userId: "u",
  range: { preset: "this_month" },
  period: { from: "2026-11-01", to: "2026-11-29" },
  previous: null,
  today: "2026-11-29",
  currency: "EGP",
  compare: false,
  granted: granted as never,
  modules,
})
const on = {
  sales: "enabled",
  purchasing: "enabled",
  accounting: "enabled",
} as WidgetContext["modules"]

const rows = async (c: WidgetContext) =>
  (
    (await createAttentionHandlers(attention).attention(c)) as {
      success: true
      data: { rows: AttentionRow[] }
    }
  ).data.rows

describe("attention list (W11)", () => {
  it("queries only rows the caller may read", async () => {
    asked.length = 0
    await rows(ctx(["read:sales-invoice"], on))
    expect(asked[0]).toEqual(["draft_sales_invoices", "overdue_receivables"])
  })
  it("never queries accounting for a caller without read:accounting", async () => {
    asked.length = 0
    await rows(ctx(["read:vendor-bill", "read:purchase-order"], on))
    expect(asked[0]).not.toContain("open_accounting_periods")
  })
  it("drops rows with a zero count", async () => {
    const r = await rows(ctx(["read:sales-invoice", "read:vendor-bill"], on))
    expect(r.map((x) => x.key)).not.toContain("draft_sales_invoices")
    expect(r.map((x) => x.key)).toContain("draft_vendor_bills")
  })
  it("leaves out a row whose module is not enabled", async () => {
    asked.length = 0
    await rows(ctx(["read:sales-invoice", "read:accounting"], { sales: "enabled", accounting: "disabled" } as never))
    expect(asked[0]).toEqual(["draft_sales_invoices", "overdue_receivables"])
  })
  it("shows nothing without the module map", async () => {
    asked.length = 0
    expect(await rows(ctx(["read:sales-invoice"], undefined))).toEqual([])
    expect(asked).toEqual([])
  })
  it("below reorder needs read:item and read:stock-movement (composite)", async () => {
    asked.length = 0
    await rows(ctx(["read:item"], { inventory: "enabled" } as never))
    expect(asked[0] ?? []).not.toContain("items_below_reorder")
    asked.length = 0
    await rows(ctx(["read:item", "read:stock-movement"], { inventory: "enabled" } as never))
    expect(asked[0]).toEqual(["items_below_reorder"])
  })
  it("overdue rows need their own permission and module", async () => {
    asked.length = 0
    await rows(ctx(["read:sales-invoice"], on))
    expect(asked[0]).toEqual(["draft_sales_invoices", "overdue_receivables"])
    expect(asked[0]).not.toContain("overdue_payables")
  })
  it("receipts not billed needs read:vendor-bill and read:purchase-receipt", async () => {
    asked.length = 0
    await rows(ctx(["read:vendor-bill"], on))
    expect(asked[0]).not.toContain("receipts_not_billed")
    asked.length = 0
    await rows(ctx(["read:vendor-bill", "read:purchase-receipt"], on))
    expect(asked[0]).toContain("receipts_not_billed")
  })
  it("omits the overdue amount for a caller without the financial grant (#1224)", async () => {
    const r = await rows(ctx(["read:sales-invoice", "read:vendor-bill"], on))
    const overdue = r.find((x) => x.key === "overdue_receivables")
    expect(overdue).toBeDefined()
    expect(overdue!.count).toBeGreaterThan(0)
    expect(overdue!.amount).toBeUndefined()
    expect(overdue!.currency).toBeUndefined()
  })
  it("keeps the overdue amount for a caller with the financial grant (#1224)", async () => {
    const r = await rows(
      ctx(["read:sales-invoice", "read:vendor-bill", "read_financial:accounting"], on)
    )
    const overdue = r.find((x) => x.key === "overdue_receivables")
    expect(overdue).toBeDefined()
    expect(overdue!.amount).toBe("40000")
    expect(overdue!.currency).toBe("EGP")
  })
})
