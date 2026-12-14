import { describe, expect, it } from "vitest"
import { createStockHandlers } from "./dashboard.stock.js"
import { createDashboardService } from "./dashboard.service.js"
import type { WidgetContext } from "./dashboard.service.js"

const snap = { belowReorder: 2, zeroOrNegative: 1, lowest: [] }

describe("stock snapshot widget", () => {
  it("returns counts and carries no value fields", async () => {
    const h = createStockHandlers({ snapshot: async () => snap })
    const r = (await h.stock_snapshot({ orgId: "o" } as WidgetContext)) as {
      success: true
      data: Record<string, unknown>
    }
    expect(r.data).toEqual(snap)
    expect(JSON.stringify(r.data)).not.toMatch(/value|cost|price/i)
  })
  it("needs both item and stock movement permission (AC15)", async () => {
    let reads = 0
    const build = (held: string[]) =>
      createDashboardService({
        repository: {
          isOrgMember: async () => true,
          getModuleStates: async () => ({ core: "enabled", inventory: "enabled" }) as never,
          getOrgSettings: async () => ({ currency: "EGP", timezone: "Africa/Cairo" }),
        },
        checker: { check: async (_s, key) => held.includes(key) },
        handlers: createStockHandlers({ snapshot: async () => (reads++, snap) }),
      })
    const q = { range: "this_month" as const, compare: true }
    const one = await build(["read:item"]).getWidget("u", "o", "stock_snapshot", q)
    const other = await build(["read:stock-movement"]).getWidget("u", "o", "stock_snapshot", q)
    const both = await build(["read:item", "read:stock-movement"]).getWidget("u", "o", "stock_snapshot", q)
    expect(one).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    expect(other).toMatchObject({ success: false, error: "ROLE_PERMISSION_DENIED" })
    expect(both.success).toBe(true)
    expect(reads).toBe(1)
  })
})
