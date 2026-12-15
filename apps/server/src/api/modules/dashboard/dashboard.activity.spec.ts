import { describe, expect, it } from "vitest"
import {
  createActivityHandlers,
  type ActivityRow,
  type ActivityType,
  type DashboardActivity,
} from "./dashboard.activity.js"
import type { WidgetContext } from "./dashboard.service.js"

const row = (type: ActivityType, n: number): ActivityRow => ({
  type,
  id: `${type}-${n}`,
  number: `N-${n}`,
  date: "2026-11-29",
  amount: "100",
  currency: "EGP",
  counterparty: null,
  postedAt: `2026-11-29T10:0${n}:00.000Z`,
})

const asked: ActivityType[][] = []
const activity: DashboardActivity = {
  recent: async (_o, types) => {
    asked.push(types)
    return types.map((t, i) => row(t, i))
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

const rows = async (c: WidgetContext) => {
  const r = (await createActivityHandlers(activity).recent_activity(c)) as {
    success: true
    data: { rows: ActivityRow[] }
  }
  return r.data.rows
}

const allOn = { sales: "enabled", purchasing: "enabled" } as WidgetContext["modules"]

describe("recent activity (W14)", () => {
  it("asks only for the types the caller may read", async () => {
    asked.length = 0
    const r = await rows(ctx(["read:sales-invoice", "read:sales-delivery"], allOn))
    expect(asked[0]).toEqual(["sales_invoice", "sales_delivery"])
    expect(r.map((x) => x.type)).toEqual(["sales_invoice", "sales_delivery"])
  })
  it("never fetches purchasing rows for a sales only caller", async () => {
    asked.length = 0
    await rows(ctx(["read:sales-invoice"], allOn))
    expect(asked[0]).not.toContain("vendor_bill")
    expect(asked[0]).not.toContain("vendor_payment")
  })
  it("leaves out a type whose module is not enabled", async () => {
    asked.length = 0
    await rows(ctx(["read:sales-invoice", "read:vendor-bill"], { sales: "enabled", purchasing: "disabled" } as never))
    expect(asked[0]).toEqual(["sales_invoice"])
  })
  it("returns nothing when the module map is missing", async () => {
    asked.length = 0
    expect(await rows(ctx(["read:sales-invoice"], undefined))).toEqual([])
    expect(asked).toEqual([])
  })
  it("nulls the amounts for a caller without the financial grant (#1224)", async () => {
    const r = await rows(ctx(["read:sales-invoice", "read:vendor-bill"], allOn))
    expect(r.length).toBeGreaterThan(0)
    for (const x of r) {
      expect(x.amount).toBeNull()
      expect(x.currency).toBeNull()
    }
    // The documents themselves stay listed: only the money goes.
    expect(r.map((x) => x.type)).toEqual(["sales_invoice", "vendor_bill"])
  })
  it("keeps the amounts for a caller with the financial grant (#1224)", async () => {
    const r = await rows(
      ctx(["read:sales-invoice", "read:vendor-bill", "read_financial:accounting"], allOn)
    )
    expect(r.map((x) => x.amount)).toEqual(["100", "100"])
    expect(r.map((x) => x.currency)).toEqual(["EGP", "EGP"])
  })
})
