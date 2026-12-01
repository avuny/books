import { describe, expect, it } from "vitest"

import {
  currencyDigits,
  formatMinorAmount,
  fromMinorUnits,
  toMinorUnits,
} from "./money.js"

describe("formatMinorAmount", () => {
  it("formats minor units with the currency code", () => {
    expect(formatMinorAmount("12500", "EGP", "en")).toBe("125.00 EGP")
    expect(formatMinorAmount("1250000", "EGP", "en")).toBe("12,500.00 EGP")
  })

  it("formats a zero amount", () => {
    expect(formatMinorAmount("0", "USD", "en")).toBe("0.00 USD")
  })

  it("formats a zero-decimal currency without a fraction", () => {
    expect(formatMinorAmount("12500", "JPY", "en")).toBe("12,500 JPY")
  })

  it("keeps the sign for a negative amount", () => {
    expect(formatMinorAmount("-500", "EGP", "en")).toBe("-5.00 EGP")
  })
})

describe("toMinorUnits", () => {
  it("converts a decimal amount to minor units", () => {
    expect(toMinorUnits("125.50", 2)).toBe("12550")
  })

  it("accepts thousands separators", () => {
    expect(toMinorUnits("1,200", 2)).toBe("120000")
  })

  it("returns null for too many fraction digits", () => {
    expect(toMinorUnits("1.234", 2)).toBeNull()
  })

  it("returns null for non-numeric input", () => {
    expect(toMinorUnits("abc", 2)).toBeNull()
    expect(toMinorUnits("-5", 2)).toBeNull()
    expect(toMinorUnits("", 2)).toBeNull()
  })
})

describe("fromMinorUnits", () => {
  it("converts minor units back to an editable decimal", () => {
    expect(fromMinorUnits("12550", 2)).toBe("125.50")
    expect(fromMinorUnits("0", 2)).toBe("0.00")
  })

  it("returns the raw value for a zero-decimal currency", () => {
    expect(fromMinorUnits("12500", 0)).toBe("12500")
  })
})

describe("currencyDigits", () => {
  it("returns 2 for EGP and USD, 0 for JPY, 2 for unknown codes", () => {
    expect(currencyDigits("EGP")).toBe(2)
    expect(currencyDigits("USD")).toBe(2)
    expect(currencyDigits("JPY")).toBe(0)
    expect(currencyDigits("XXX")).toBe(2)
  })
})
