import { describe, expect, it } from "vitest"

import {
  defaultUnitPrice,
  isAutoSellingPrice,
  pickUnitSellingPrice,
  type ItemUnitSellingPrices,
} from "./line-defaults"

describe("defaultUnitPrice", () => {
  it("fills the item's selling price into an untouched line", () => {
    expect(defaultUnitPrice("15", "")).toBe("15")
  })

  it("fills the selling price over the zero a new line starts with", () => {
    // A fresh line carries "0", which is not a price the user chose.
    expect(defaultUnitPrice("15", "0")).toBe("15")
    expect(defaultUnitPrice("15", "0.00")).toBe("15")
  })

  it("leaves a price the user typed alone", () => {
    expect(defaultUnitPrice("15", "20")).toBeNull()
    expect(defaultUnitPrice(null, "20")).toBeNull()
  })

  it("leaves anything it cannot read as a number alone rather than overwriting it", () => {
    expect(defaultUnitPrice("15", "abc")).toBeNull()
  })

  it("asks for a price when the item has no selling price, instead of filling its cost", () => {
    // The whole point of #1547: a blank field asks, a cost price answers wrongly.
    expect(defaultUnitPrice(null, "")).toBe("")
    expect(defaultUnitPrice(null, "0")).toBe("")
  })
})

// #1612: 1 box = 12 pc; piece sells at 150, the box is configured at 2800 sell.
const prices: ItemUnitSellingPrices = {
  baseUnitId: "pc",
  sellingPrice: "150",
  byUnit: { box: "2800" },
  factorByUnit: { pc: "1", box: "12", dozen: "12" },
}

describe("pickUnitSellingPrice", () => {
  it("uses the unit's own selling price when the unit changes piece -> box", () => {
    expect(pickUnitSellingPrice(prices, "box")).toBe("2800")
  })

  it("returns the base selling price for the base unit (box -> piece)", () => {
    expect(pickUnitSellingPrice(prices, "pc")).toBe("150")
  })

  it("falls back to base selling price x factor when the unit has no own price", () => {
    expect(pickUnitSellingPrice(prices, "dozen")).toBe("1800")
  })

  it("multiplies decimals exactly, without float rounding", () => {
    const p: ItemUnitSellingPrices = {
      baseUnitId: "pc",
      sellingPrice: "0.1",
      byUnit: {},
      factorByUnit: { pc: "1", pack: "3" },
    }
    expect(pickUnitSellingPrice(p, "pack")).toBe("0.3")
  })

  it("returns null when no price can be derived, so the field is left for the user", () => {
    expect(pickUnitSellingPrice(prices, "crate")).toBeNull()
    expect(pickUnitSellingPrice(undefined, "box")).toBeNull()
    expect(pickUnitSellingPrice(prices, "")).toBeNull()
    expect(
      pickUnitSellingPrice({ ...prices, sellingPrice: null, byUnit: {} }, "box")
    ).toBeNull()
  })
})

describe("isAutoSellingPrice", () => {
  it("allows re-derivation while the field still holds an item/derived price", () => {
    // The QA defect: the line held the piece price 150 after switching to box.
    expect(isAutoSellingPrice(prices, "150")).toBe(true)
    expect(isAutoSellingPrice(prices, "150.00")).toBe(true)
    expect(isAutoSellingPrice(prices, "2800")).toBe(true)
    expect(isAutoSellingPrice(prices, "1800")).toBe(true)
    expect(isAutoSellingPrice(prices, "")).toBe(true)
    expect(isAutoSellingPrice(prices, "0")).toBe(true)
  })

  it("keeps a price the user typed that matches no item/derived price", () => {
    expect(isAutoSellingPrice(prices, "2600")).toBe(false)
    expect(isAutoSellingPrice(undefined, "2600")).toBe(false)
  })
})
