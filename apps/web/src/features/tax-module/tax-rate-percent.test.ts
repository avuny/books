import { describe, expect, it } from "vitest"
import { parseRatePercent } from "./tax-rate-percent"

describe("parseRatePercent (#2254)", () => {
  it("reads 14 as 14% = 1400 basis points, not 0.14%", () => {
    expect(parseRatePercent("14")).toEqual({ ok: true, rateBps: 1400 })
  })

  it("keeps fractional percents exact to the basis point", () => {
    expect(parseRatePercent("14.5")).toEqual({ ok: true, rateBps: 1450 })
    expect(parseRatePercent("0.14")).toEqual({ ok: true, rateBps: 14 })
    expect(parseRatePercent("2.50")).toEqual({ ok: true, rateBps: 250 })
    expect(parseRatePercent("0")).toEqual({ ok: true, rateBps: 0 })
    expect(parseRatePercent("100")).toEqual({ ok: true, rateBps: 10000 })
  })

  it("accepts a trailing percent sign and Arabic-Indic digits", () => {
    expect(parseRatePercent("14%")).toEqual({ ok: true, rateBps: 1400 })
    expect(parseRatePercent("١٤")).toEqual({ ok: true, rateBps: 1400 })
    expect(parseRatePercent("١٤٫٥٪")).toEqual({ ok: true, rateBps: 1450 })
  })

  it("refuses empty, non-numeric and over-precise entries instead of guessing", () => {
    for (const raw of ["", "  ", "abc", "14.555", "1,000", ".5", "14."]) {
      expect(parseRatePercent(raw), raw).toEqual({
        ok: false,
        reason: "invalid",
      })
    }
  })

  it("names the negative and ceiling failures separately", () => {
    expect(parseRatePercent("-1")).toEqual({ ok: false, reason: "negative" })
    expect(parseRatePercent("100.01")).toEqual({
      ok: false,
      reason: "aboveCeiling",
    })
    expect(parseRatePercent("1400")).toEqual({
      ok: false,
      reason: "aboveCeiling",
    })
  })
})
