import { describe, expect, it } from "vitest"
import {
  addMonths,
  earliestDate,
  fromScaled6,
  isAssemblyDateInFuture,
  isOutputExpiryAllowed,
  outputExpiryCap,
  roundHalfUpDiv,
  scaleComponentBaseQty,
  scaleCostLineAmountMinor,
  toScaled6,
} from "./rules.js"

describe("decimal helpers", () => {
  it("round trips six-decimal strings", () => {
    for (const value of ["0", "1", "1.5", "12.345678", "0.000001", "1000.1"]) {
      expect(fromScaled6(toScaled6(value))).toBe(value.replace(/\.0+$/, "").replace(/^(\d+)$/, "$1"))
    }
  })

  it("rounds half up", () => {
    expect(roundHalfUpDiv(1n, 2n)).toBe(1n)
    expect(roundHalfUpDiv(1n, 3n)).toBe(0n)
    expect(roundHalfUpDiv(2n, 3n)).toBe(1n)
    expect(roundHalfUpDiv(5n, 2n)).toBe(3n)
  })
})

describe("scaleComponentBaseQty (SPEC R9)", () => {
  it("scales the BOM line by the output ratio", () => {
    // BOM makes 1 pc; the order makes 10 pc; each set uses 3 candles.
    expect(
      scaleComponentBaseQty({
        bomLineBaseQty: "3",
        orderOutputBaseQty: "10",
        bomOutputBaseQty: "1",
        scrapPercent: "0",
      })
    ).toBe("30")
  })

  it("applies scrap percent", () => {
    expect(
      scaleComponentBaseQty({
        bomLineBaseQty: "3",
        orderOutputBaseQty: "10",
        bomOutputBaseQty: "1",
        scrapPercent: "2.5",
      })
    ).toBe("30.75")
  })

  it("rounds half up to six decimals per line, without rounding the factor", () => {
    // 1 / 3 = 0.333333... ; 3 x 1/3 = 1 exactly, not 0.999999
    expect(
      scaleComponentBaseQty({
        bomLineBaseQty: "3",
        orderOutputBaseQty: "1",
        bomOutputBaseQty: "3",
        scrapPercent: "0",
      })
    ).toBe("1")
    // 0.0000005 rounds up at the sixth decimal
    expect(
      scaleComponentBaseQty({
        bomLineBaseQty: "0.000001",
        orderOutputBaseQty: "1.5",
        bomOutputBaseQty: "1",
        scrapPercent: "0",
      })
    ).toBe("0.000002")
  })

  it("handles a BOM that makes 12 while the order makes 10", () => {
    expect(
      scaleComponentBaseQty({
        bomLineBaseQty: "1",
        orderOutputBaseQty: "10",
        bomOutputBaseQty: "12",
        scrapPercent: "0",
      })
    ).toBe("0.833333")
  })
})

describe("scaleCostLineAmountMinor (SPEC R10)", () => {
  it("multiplies the amount by the factor and rounds to whole minor units", () => {
    expect(
      scaleCostLineAmountMinor({ amountMinor: "1500", orderOutputBaseQty: "10", bomOutputBaseQty: "1" })
    ).toBe("15000")
    // 100 x (1/3) = 33.33 -> 33
    expect(scaleCostLineAmountMinor({ amountMinor: "100", orderOutputBaseQty: "1", bomOutputBaseQty: "3" })).toBe("33")
    // 150 x (1/3) = 50 exactly
    expect(scaleCostLineAmountMinor({ amountMinor: "150", orderOutputBaseQty: "1", bomOutputBaseQty: "3" })).toBe("50")
    // 0.5 rounds up
    expect(scaleCostLineAmountMinor({ amountMinor: "1", orderOutputBaseQty: "1", bomOutputBaseQty: "2" })).toBe("1")
  })
})

describe("dates (SPEC R14, R24)", () => {
  it("adds months and clamps to the month end", () => {
    expect(addMonths("2026-11-30", 24)).toBe("2028-11-30")
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28")
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15")
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-28")
  })

  it("takes the earliest date", () => {
    expect(earliestDate(["2027-03-01", null, "2026-12-31", undefined])).toBe("2026-12-31")
    expect(earliestDate([null, undefined])).toBeNull()
  })

  it("caps shelf life by the earliest component expiry", () => {
    expect(
      outputExpiryCap({ manufacturedOn: "2026-11-30", shelfLifeMonths: 24, componentExpiries: ["2027-03-01"] })
    ).toBe("2027-03-01")
    expect(
      outputExpiryCap({ manufacturedOn: "2026-11-30", shelfLifeMonths: 24, componentExpiries: [null] })
    ).toBe("2028-11-30")
    expect(outputExpiryCap({ manufacturedOn: "2026-11-30", shelfLifeMonths: null, componentExpiries: [] })).toBeNull()
    expect(
      outputExpiryCap({ manufacturedOn: "2026-11-30", shelfLifeMonths: 24, componentExpiries: ["2030-01-01"] })
    ).toBe("2028-11-30")
  })

  it("allows shortening the expiry but never lengthening it past the cap", () => {
    expect(isOutputExpiryAllowed("2027-02-01", "2027-03-01")).toBe(true)
    expect(isOutputExpiryAllowed("2027-03-01", "2027-03-01")).toBe(true)
    expect(isOutputExpiryAllowed("2027-04-01", "2027-03-01")).toBe(false)
    expect(isOutputExpiryAllowed("2030-01-01", null)).toBe(true)
  })

  it("rejects a future assembly date", () => {
    expect(isAssemblyDateInFuture("2026-12-02", "2026-12-01")).toBe(true)
    expect(isAssemblyDateInFuture("2026-12-01", "2026-12-01")).toBe(false)
    expect(isAssemblyDateInFuture("2026-11-25", "2026-12-01")).toBe(false)
  })
})
