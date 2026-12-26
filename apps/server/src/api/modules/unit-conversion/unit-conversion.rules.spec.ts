import { describe, expect, it } from "vitest"
import {
  checkConversionUnits,
  checkFactor,
  invertFactor,
  isValidFactor,
  lookupFactor,
  normalizeDecimal,
  unitQtyFromBase,
  type ConversionUnitRef,
} from "./unit-conversion.rules.js"

const u = (id: string, type: ConversionUnitRef["type"] = "weight", isActive = true): ConversionUnitRef => ({
  id,
  type,
  isActive,
})

describe("factor checks", () => {
  it("accepts positive decimals that fit numeric(24, 12) and normalizes them", () => {
    expect(isValidFactor("1000")).toBe(true)
    expect(isValidFactor("0.000000000001")).toBe(true)
    expect(normalizeDecimal("0.010000000000")).toBe("0.01")
    expect(checkFactor("007.50")).toEqual({ ok: true, value: "7.5" })
  })
  it("refuses zero, negatives, junk and too many digits", () => {
    for (const bad of ["0", "0.0", "-1", "abc", "", "1e3", "1.1234567890123", "1234567890123"])
      expect(isValidFactor(bad), bad).toBe(false)
    const r = checkFactor("0")
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.violation.error).toBe("UNIT_CONVERSION_INVALID_FACTOR")
  })
})

describe("checkConversionUnits (same type only)", () => {
  it("accepts two different active units of one type", () => {
    const r = checkConversionUnits("kg", "g", [u("kg"), u("g")])
    expect(r.ok).toBe(true)
  })
  it("refuses the same unit twice", () => {
    const r = checkConversionUnits("kg", "kg", [u("kg")])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.violation.error).toBe("UNIT_CONVERSION_SAME_UNIT")
  })
  it("refuses different types (kg to metre)", () => {
    const r = checkConversionUnits("kg", "m", [u("kg"), u("m", "length")])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.violation.error).toBe("UNIT_CONVERSION_TYPE_MISMATCH")
  })
  it("refuses a missing or inactive unit", () => {
    for (const found of [[u("kg")], [u("kg"), u("g", "weight", false)]]) {
      const r = checkConversionUnits("kg", "g", found)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.violation.error).toBe("UNIT_CONVERSION_UNIT_NOT_FOUND")
    }
  })
})

describe("invertFactor", () => {
  it("returns 1 / factor at 12 decimals", () => {
    expect(invertFactor("1000")).toBe("0.001")
    expect(invertFactor("0.001")).toBe("1000")
    expect(invertFactor("12")).toBe("0.083333333333")
    expect(invertFactor("1")).toBe("1")
    expect(invertFactor("3")).toBe("0.333333333333")
  })
})

describe("unitQtyFromBase", () => {
  it("truncates at the document quantity scale, so the quantity never exceeds the base it came from", () => {
    // 2/3 rounded up would be 0.666667, which multiplies back to 2.000001 and the write path refuses it.
    expect(unitQtyFromBase("2", "3")).toBe("0.666666")
    expect(unitQtyFromBase("5", "7")).toBe("0.714285")
    expect(unitQtyFromBase("2", "12")).toBe("0.166666")
  })
  it("returns the whole quantity when the factor divides it evenly (#1379 drift case)", () => {
    // The float path gave 3 x (1/3).toFixed(6) = 0.999999 here.
    expect(unitQtyFromBase("3", "3")).toBe("1")
    expect(unitQtyFromBase("4", "2")).toBe("2")
    expect(unitQtyFromBase("10", "1")).toBe("10")
    expect(unitQtyFromBase("1", "1000")).toBe("0.001")
  })
  it("keeps the places a reciprocal times a quantity loses", () => {
    // One division, not a rounded reciprocal multiplied back.
    expect(unitQtyFromBase("1000000", "3")).toBe("333333.333333")
  })
})

describe("lookupFactor (direct rules only, inverse = 1 / factor, no chaining)", () => {
  const rule = (fromUnitId: string, toUnitId: string, factor: string, isActive = true) => ({
    fromUnitId,
    toUnitId,
    factor,
    isActive,
  })
  const rules = [rule("kg", "g", "1000.000000000000"), rule("g", "mg", "1000")]

  it("answers the stored direction with the stored factor", () => {
    expect(lookupFactor(rules, "kg", "g")).toEqual({ factor: "1000", inverse: false })
  })
  it("answers the reverse direction with 1 / factor", () => {
    expect(lookupFactor(rules, "g", "kg")).toEqual({ factor: "0.001", inverse: true })
  })
  it("never chains: kg to mg has no direct rule even though kg-g and g-mg exist", () => {
    expect(lookupFactor(rules, "kg", "mg")).toBeNull()
    expect(lookupFactor(rules, "mg", "kg")).toBeNull()
  })
  it("ignores inactive rules", () => {
    expect(lookupFactor([rule("kg", "g", "1000", false)], "kg", "g")).toBeNull()
    expect(lookupFactor([rule("kg", "g", "1000", false)], "g", "kg")).toBeNull()
  })
})
