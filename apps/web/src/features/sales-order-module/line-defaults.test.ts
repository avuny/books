import { describe, expect, it } from "vitest"

import { defaultUnitPrice } from "./line-defaults"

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
