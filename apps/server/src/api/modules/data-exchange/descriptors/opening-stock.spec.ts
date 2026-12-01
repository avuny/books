import { describe, expect, it } from "vitest"
import { openingStockDescriptor as d } from "./opening-stock.js"
import { importKey } from "../data-exchange.permissions.js"

const ok = { itemId: "i", locationId: "l", batchNumber: "L1", quantity: "10", unitCost: "5", asOf: "2026-11-30" }
const fields = (row: Record<string, unknown>) => {
  const r = d.validate(row)
  return r.ok ? [] : r.issues.map((i) => i.field)
}

describe("item_opening_stock descriptor", () => {
  it("accepts a complete row and an explicit zero cost", () => {
    expect(fields(ok)).toEqual([])
    expect(fields({ ...ok, unitCost: "0" })).toEqual([])
  })
  it("refuses blank location, batch, quantity, cost and as-of date (nothing is defaulted)", () => {
    expect(fields({ itemId: "i" }).sort()).toEqual(["asOf", "batchNumber", "locationId", "quantity", "unitCost"])
  })
  it("refuses a zero or malformed quantity, bad dates and an expiry before manufacture", () => {
    expect(fields({ ...ok, quantity: "0" })).toEqual(["quantity"])
    expect(fields({ ...ok, asOf: "30/11/2026" })).toEqual(["asOf"])
    expect(fields({ ...ok, manufacturedOn: "2026-05-01", expiresOn: "2026-01-01" })).toEqual(["expiresOn"])
  })
  it("is guarded by the item import permission", () => {
    expect(importKey("item_opening_stock")).toBe("import:item")
  })
  it("matches the batch of an item at a location by its natural key", () => {
    expect(d.keyOf({ itemId: "A", locationId: "B", batchNumber: "l1" })).toBe("a|b|l1")
  })
})
