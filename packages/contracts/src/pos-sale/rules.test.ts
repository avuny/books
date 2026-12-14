import { describe, expect, it } from "vitest"
import { baseUnitSellingPrice } from "./rules.js"

describe("baseUnitSellingPrice (bug #995)", () => {
  it("returns the item column when only it has a price", () => {
    expect(baseUnitSellingPrice("90.000000", null)).toBe("90.000000")
  })

  it("falls back to a stored base row when the item column is null", () => {
    expect(baseUnitSellingPrice(null, "0.120000")).toBe("0.120000")
  })

  it("the item column wins when both carry a price and they differ", () => {
    expect(baseUnitSellingPrice("5", "0.12")).toBe("5")
  })

  it("is null when neither source has a price", () => {
    expect(baseUnitSellingPrice(null, null)).toBeNull()
    expect(baseUnitSellingPrice(undefined, undefined)).toBeNull()
  })
})
