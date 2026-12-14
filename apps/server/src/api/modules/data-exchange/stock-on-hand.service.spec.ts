import { describe, expect, it } from "vitest"
import type { StockOnHandRow } from "@avuny/contracts"
import { createStockOnHandMethods } from "./stock-on-hand.service.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const ME = "22222222-2222-4222-8222-222222222222"
const WH = "44444444-4444-4444-8444-444444444444"

const ROW: StockOnHandRow = {
  itemId: "i1",
  itemName: "Cement",
  sku: "CEM-50",
  method: "fifo",
  warehouseId: WH,
  locationId: "l1",
  qtyOnHand: "20.000000",
  unitCostMinor: "1250",
  valueMinor: "25000",
}

function setup(allowed = true) {
  const calls: { orgId?: string; warehouseId?: string } = {}
  const methods = createStockOnHandMethods({
    can: async () => allowed,
    now: () => new Date("2026-12-01T21:00:00.000Z"),
    stockOnHand: async (orgId, warehouseId) => {
      calls.orgId = orgId
      calls.warehouseId = warehouseId
      return { rows: [ROW], totalValueMinor: warehouseId ? null : "25000" }
    },
    getTrialBalance: async () => ({
      success: true as const,
      data: { asOf: "2026-12-01", currency: "EGP", rows: [], groups: [], totals: { debit: "0", credit: "0" } } as never,
    }),
  })
  return { methods, calls }
}

describe("getStockOnHand", () => {
  it("returns the report with an exact total for the unfiltered read", async () => {
    const { methods } = setup()
    const result = await methods.getStockOnHand(ME, ORG, {})
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      generatedAt: "2026-12-01T21:00:00.000Z",
      totalValueMinor: "25000",
    })
    expect(result.data.rows).toEqual([ROW])
  })

  it("passes the warehouse filter through and carries no exact total", async () => {
    const { methods, calls } = setup()
    const result = await methods.getStockOnHand(ME, ORG, { warehouseId: WH })
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(calls).toEqual({ orgId: ORG, warehouseId: WH })
    expect(result.data.totalValueMinor).toBeNull()
  })

  it("refuses a caller without the opening stock import key", async () => {
    const { methods } = setup(false)
    const result = await methods.getStockOnHand(ME, ORG, {})
    expect(result).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
  })
})

describe("getTrialBalanceReport", () => {
  it("returns the accounting trial balance for a permitted caller", async () => {
    const { methods } = setup()
    const result = await methods.getTrialBalanceReport(ME, ORG, {})
    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({ asOf: "2026-12-01", currency: "EGP" })
  })

  it("refuses a caller without the opening balances import key", async () => {
    const { methods } = setup(false)
    const result = await methods.getTrialBalanceReport(ME, ORG, {})
    expect(result).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
  })
})
