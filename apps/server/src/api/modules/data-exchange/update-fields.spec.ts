import { describe, expect, it } from "vitest"
import { pickUpdatable } from "./update-fields.js"

describe("pickUpdatable", () => {
  it("keeps real values and drops fields that are not updatable", () => {
    expect(pickUpdatable("item", { name: "Pen", sellingPrice: "5", type: "X" })).toEqual({ name: "Pen", sellingPrice: "5" })
  })
  it("a blank cell leaves the existing value unchanged (null, empty, whitespace)", () => {
    expect(pickUpdatable("item", { name: "Pen", barcode: null, description: "", sku: "   " })).toEqual({ name: "Pen" })
  })
  it("never treats false or 0 as blank", () => {
    expect(pickUpdatable("item", { isActive: false, reorderPoint: 0 })).toEqual({ isActive: false, reorderPoint: 0 })
  })
})
