import { describe, expect, it } from "vitest"
import { isAutoPrice, pickUnitPrice, type ItemUnitPrices } from "./unit-price"

const p: ItemUnitPrices = {
  baseUnitId: "pc",
  costPrice: "10",
  byUnit: { box: "110" },
}

describe("pickUnitPrice", () => {
  it("uses the unit price, then the base cost price for the base unit", () => {
    expect(pickUnitPrice(p, "box")).toBe("110")
    expect(pickUnitPrice(p, "pc")).toBe("10")
  })
  it("derives a global unit's cost as base cost x factor (#570)", () => {
    const g: ItemUnitPrices = {
      ...p,
      factorByUnit: { pc: "1", dozen: "12", gram: "0.001" },
    }
    expect(pickUnitPrice(g, "dozen")).toBe("120")
    expect(pickUnitPrice(g, "gram")).toBe("0.01")
    expect(pickUnitPrice({ ...g, costPrice: null }, "dozen")).toBeNull()
    expect(isAutoPrice(g, "120")).toBe(true)
  })
  it("returns null when the unit has no known price", () => {
    expect(pickUnitPrice(p, "dozen")).toBeNull()
    expect(pickUnitPrice(undefined, "pc")).toBeNull()
    expect(pickUnitPrice(p, "")).toBeNull()
  })
})

describe("isAutoPrice", () => {
  it("allows overwrite for empty, zero and item prices", () => {
    expect(isAutoPrice(p, "")).toBe(true)
    expect(isAutoPrice(p, "0")).toBe(true)
    expect(isAutoPrice(p, "10.00")).toBe(true)
    expect(isAutoPrice(p, "110")).toBe(true)
  })
  it("keeps a price the user typed", () => {
    expect(isAutoPrice(p, "12.5")).toBe(false)
    expect(isAutoPrice(undefined, "12.5")).toBe(false)
  })
})
