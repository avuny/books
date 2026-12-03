import { describe, expect, it } from "vitest"
import { TaxErrorCode } from "@avuny/contracts"
import { pickEffectiveRate, planRateInsert, type RateWindow } from "./tax.rates.js"

/** TEST rates only, not statutory figures. */
const r = (id: string, from: string, to: string | null, rateBps = 1000): RateWindow => ({ id, rateBps, effectiveFrom: from, effectiveTo: to })

describe("pickEffectiveRate", () => {
  const rates = [r("a", "2026-01-01", "2026-07-01", 1000), r("b", "2026-07-01", null, 1200)]
  it("day before the first row has no rate", () => expect(pickEffectiveRate(rates, "2025-12-31")).toBeNull())
  it("first day of a row is inside it", () => expect(pickEffectiveRate(rates, "2026-01-01")?.id).toBe("a"))
  it("last day of a closed row is inside it, the end date is exclusive", () => {
    expect(pickEffectiveRate(rates, "2026-06-30")?.id).toBe("a")
    expect(pickEffectiveRate(rates, "2026-07-01")?.id).toBe("b")
  })
  it("open ended row matches any later date", () => expect(pickEffectiveRate(rates, "2099-01-01")?.id).toBe("b"))
  it("a late dated document picks the rate valid on its tax date", () => expect(pickEffectiveRate(rates, "2026-03-15")?.rateBps).toBe(1000))
  it("a gap between rows has no rate", () => {
    const gap = [r("a", "2026-01-01", "2026-02-01"), r("b", "2026-03-01", null)]
    expect(pickEffectiveRate(gap, "2026-02-15")).toBeNull()
  })
})

describe("planRateInsert", () => {
  it("first row needs no closing", () => {
    expect(planRateInsert([], { effectiveFrom: "2026-01-01", effectiveTo: null })).toEqual({ ok: true, closeRateId: null, closeAt: null })
  })
  it("a later open ended row closes the current open ended row at its start", () => {
    expect(planRateInsert([r("a", "2026-01-01", null)], { effectiveFrom: "2026-07-01", effectiveTo: null })).toEqual({
      ok: true,
      closeRateId: "a",
      closeAt: "2026-07-01",
    })
  })
  it("refuses a start on or before the current open ended start", () => {
    for (const from of ["2026-01-01", "2025-06-01"]) {
      expect(planRateInsert([r("a", "2026-01-01", null)], { effectiveFrom: from, effectiveTo: null })).toEqual({
        ok: false,
        code: TaxErrorCode.TAX_RATE_OVERLAP,
      })
    }
  })
  it("refuses a bounded row inside an existing row (no splitting)", () => {
    expect(planRateInsert([r("a", "2026-01-01", null)], { effectiveFrom: "2026-03-01", effectiveTo: "2026-04-01" }).ok).toBe(false)
  })
  it("accepts a row that starts exactly where a closed row ends", () => {
    expect(planRateInsert([r("a", "2026-01-01", "2026-07-01")], { effectiveFrom: "2026-07-01", effectiveTo: null }).ok).toBe(true)
  })
  it("refuses a row that overlaps a closed row by one day", () => {
    expect(planRateInsert([r("a", "2026-01-01", "2026-07-01")], { effectiveFrom: "2026-06-30", effectiveTo: null }).ok).toBe(false)
  })
  it("refuses an empty or inverted range", () => {
    expect(planRateInsert([], { effectiveFrom: "2026-01-01", effectiveTo: "2026-01-01" }).ok).toBe(false)
  })
  it("refuses a row that would overlap two rows", () => {
    const rows = [r("a", "2026-01-01", "2026-02-01"), r("b", "2026-02-01", null)]
    expect(planRateInsert(rows, { effectiveFrom: "2026-01-15", effectiveTo: null }).ok).toBe(false)
  })
})
