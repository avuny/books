import { describe, expect, it } from "vitest"
import { unitsDescriptor as d } from "./units.js"

describe("units descriptor", () => {
  it("accepts a valid row", () => {
    expect(d.validate({ name: "Kilogram", symbol: "kg", type: "weight" }).ok).toBe(true)
  })
  it("reports field issues", () => {
    const r = d.validate({ name: "", symbol: "kg" })
    expect(r.ok).toBe(false)
  })
  it("builds a case-insensitive key", () => {
    expect(d.keyOf({ name: " Box ", symbol: "BX" })).toBe("bx|box")
  })
})
