import { describe, expect, it } from "vitest"
import { fitsReturnable, returnableBaseQty } from "./rules.js"

describe("returnableBaseQty (SPEC R4)", () => {
  it("is what is left of the delivered quantity", () => {
    expect(returnableBaseQty("10", "4")).toBe("6")
    expect(returnableBaseQty("10", "0")).toBe("10")
  })

  it("is zero once everything came back", () => {
    expect(returnableBaseQty("10", "10")).toBe("0")
  })

  it("never goes negative, even when the stored sum is somehow larger", () => {
    expect(returnableBaseQty("10", "12")).toBe("0")
  })

  it("keeps six decimals", () => {
    expect(returnableBaseQty("2.5", "0.75")).toBe("1.75")
  })
})

describe("fitsReturnable", () => {
  it("accepts exactly what is left and less", () => {
    expect(fitsReturnable("6", "6")).toBe(true)
    expect(fitsReturnable("0.5", "6")).toBe(true)
  })

  it("rejects more than what is left", () => {
    expect(fitsReturnable("6.000001", "6")).toBe(false)
    expect(fitsReturnable("7", "6")).toBe(false)
  })
})
