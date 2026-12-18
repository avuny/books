import { describe, expect, it } from "vitest"

import { formatMinorAmount, minorToDecimal } from "./format-amount"
import { formatJournalDate } from "./format-date"

describe("minorToDecimal", () => {
  it("inserts the decimal point by currency digits", () => {
    expect(minorToDecimal("42000", 2)).toBe("420.00")
    expect(minorToDecimal("5", 2)).toBe("0.05")
    expect(minorToDecimal("0", 2)).toBe("0.00")
    expect(minorToDecimal("1234567", 3)).toBe("1234.567")
    expect(minorToDecimal("500", 0)).toBe("500")
  })

  it("keeps the sign", () => {
    expect(minorToDecimal("-42000", 2)).toBe("-420.00")
    expect(minorToDecimal("-5", 2)).toBe("-0.05")
  })
})

describe("formatMinorAmount", () => {
  it("formats minor units as currency", () => {
    expect(formatMinorAmount("42000", "USD", "en-US")).toBe("$420.00")
    expect(formatMinorAmount("0", "USD", "en-US")).toBe("$0.00")
  })

  it("renders the bare symbol in Arabic, not the Latin disambiguator", () => {
    const ar = formatMinorAmount("42000", "USD", "ar")
    expect(ar).toContain("$")
    expect(ar).not.toContain("US$")
    expect(formatMinorAmount("42000", "GBP", "ar")).not.toContain("UK£")
    // Arabic-script symbols are Intl's and stay untouched.
    expect(formatMinorAmount("42000", "EGP", "ar")).toContain("ج.م.")
  })

  it("falls back to decimal plus code for an unknown currency", () => {
    expect(formatMinorAmount("42000", "ZZZ", "en-US")).toContain("420.00")
  })
})

describe("formatJournalDate", () => {
  it("renders the business date without shifting days", () => {
    expect(formatJournalDate("2026-12-10", "en-US")).toBe("Dec 10, 2026")
    expect(formatJournalDate("2026-12-10T00:00:00.000Z", "en-US")).toBe(
      "Dec 10, 2026"
    )
  })

  it("renders a dash for a missing date", () => {
    expect(formatJournalDate(null)).toBe("—")
    expect(formatJournalDate(undefined)).toBe("—")
  })
})
