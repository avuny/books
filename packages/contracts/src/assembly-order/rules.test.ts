import { describe, expect, it } from "vitest"
import {
  addMonths,
  expectedAssemblyCostLineAmountMinor,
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

describe("half-up rounding rule (SPEC R9, R10, R21)", () => {
  const qty = (bom: string, order: string, bomOut: string, scrap = "0") =>
    scaleComponentBaseQty({ bomLineBaseQty: bom, orderOutputBaseQty: order, bomOutputBaseQty: bomOut, scrapPercent: scrap })
  const cost = (amount: string, order: string, bomOut: string) =>
    scaleCostLineAmountMinor({ amountMinor: amount, orderOutputBaseQty: order, bomOutputBaseQty: bomOut })

  it("R9: an exact tie at the seventh decimal rounds up, just below it rounds down", () => {
    // 0.000001 x 0.5 = 0.0000005 (tie) -> 0.000001
    expect(qty("0.000001", "0.5", "1")).toBe("0.000001")
    // 0.000003 x 0.5 = 0.0000015 (tie) -> 0.000002
    expect(qty("0.000003", "0.5", "1")).toBe("0.000002")
    // 0.000001 x 0.4999999 is below the tie -> 0
    expect(qty("0.000001", "0.499999", "1")).toBe("0")
    // 0.000001 x 0.500001 is above the tie -> 0.000001
    expect(qty("0.000001", "0.500001", "1")).toBe("0.000001")
  })

  it("R9: scrap is applied before the single rounding step", () => {
    // 0.000005 with 10% scrap = 0.0000055 -> 0.000006
    expect(qty("0.000005", "1", "1", "10")).toBe("0.000006")
    // 0.000004 with 12.5% scrap = 0.0000045 (tie) -> 0.000005
    expect(qty("0.000004", "1", "1", "12.5")).toBe("0.000005")
  })

  it("R9: a repeating factor is not rounded before the multiply", () => {
    // 2 / 3 of 1 = 0.666667 (half up), 1 / 3 of 1 = 0.333333
    expect(qty("1", "2", "3")).toBe("0.666667")
    expect(qty("1", "1", "3")).toBe("0.333333")
  })

  it("R10: whole minor units round half up at the .5 boundary", () => {
    expect(cost("1", "1", "2")).toBe("1") // 0.5 -> 1
    expect(cost("3", "1", "2")).toBe("2") // 1.5 -> 2
    expect(cost("5", "1", "2")).toBe("3") // 2.5 -> 3
    expect(cost("7", "1", "2")).toBe("4") // 3.5 -> 4
    expect(cost("999", "1", "1000")).toBe("1") // 0.999 -> 1
    expect(cost("499", "1", "1000")).toBe("0") // 0.499 -> 0
    expect(cost("500", "1", "1000")).toBe("1") // 0.5 -> 1
  })

  it("R21: amount = quantity x rate rounds half up to whole minor units", () => {
    expect(expectedAssemblyCostLineAmountMinor("0.5", "1")).toBe("1") // 0.5 -> 1
    expect(expectedAssemblyCostLineAmountMinor("1.5", "1")).toBe("2") // 1.5 -> 2
    expect(expectedAssemblyCostLineAmountMinor("2.5", "1")).toBe("3") // 2.5 -> 3
    expect(expectedAssemblyCostLineAmountMinor("0.499999", "1")).toBe("0")
    expect(expectedAssemblyCostLineAmountMinor("3", "500")).toBe("1500")
    expect(expectedAssemblyCostLineAmountMinor("0.333333", "3")).toBe("1") // 0.999999 -> 1
  })
})
