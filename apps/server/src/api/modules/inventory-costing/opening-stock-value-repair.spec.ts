import { describe, expect, it } from "vitest"
import { selectOpeningStockRepairCandidates, type OpeningLayerRow } from "./opening-stock-value-repair.js"

const CUTOFF = "2026-12-24T01:00:00.000Z"
const layer = (o: Partial<OpeningLayerRow> = {}): OpeningLayerRow => ({
  orgId: "org-1",
  layerId: "layer-1",
  sourceId: "src-1",
  currency: "USD",
  receivedValue: 100,
  remainingValue: 90,
  journalAmountMinor: 100,
  createdAt: "2026-12-01T10:00:00.000Z",
  ...o,
})

describe("selectOpeningStockRepairCandidates", () => {
  it("calls a pre-cutoff layer that equals its journal a legacy suspect and reports the difference", () => {
    const s = selectOpeningStockRepairCandidates([layer()], CUTOFF)
    expect(s.summary.legacySuspect).toBe(1)
    expect(s.summary.organisationsWithSuspects).toBe(1)
    expect(s.rows[0]).toMatchObject({ repairClass: "LEGACY_SUSPECT", exponent: 2, wouldBeReceivedValue: 10_000 })
    expect(s.summary.receivedDifferenceMinor).toBe(9_900)
    expect(s.summary.remainingDifferenceMinor).toBe(8_910)
  })

  it("excludes a layer written after the cutoff, because journal equality cannot tell it from the defect", () => {
    const s = selectOpeningStockRepairCandidates([layer({ createdAt: "2026-12-24T02:00:00.000Z" })], CUTOFF)
    expect(s.summary.legacySuspect).toBe(0)
    expect(s.summary.byClass.POST_FIX).toBe(1)
    expect(s.rows[0]!.repairClass).toBe("POST_FIX")
  })

  it("excludes a pre-cutoff layer that was already multiplied once", () => {
    const s = selectOpeningStockRepairCandidates([layer({ receivedValue: 10_000, remainingValue: 9_000 })], CUTOFF)
    expect(s.summary.legacySuspect).toBe(0)
    expect(s.summary.byClass.LEGACY_ALREADY_MULTIPLIED).toBe(1)
  })

  it("offers no candidate and no total when no cutoff is given", () => {
    const s = selectOpeningStockRepairCandidates([layer()], null)
    expect(s.summary.legacySuspect).toBe(0)
    expect(s.summary.receivedDifferenceMinor).toBe(0)
    expect(s.summary.caveats[0]).toMatch(/No cutoff/)
  })

  it("skips a zero-decimal currency, a layer with no journal, and a value that matches nothing", () => {
    const s = selectOpeningStockRepairCandidates(
      [
        layer({ layerId: "l-jpy", currency: "JPY" }),
        layer({ layerId: "l-nojournal", journalAmountMinor: null }),
        layer({ layerId: "l-odd", receivedValue: 250 }),
      ],
      CUTOFF
    )
    expect(s.summary.legacySuspect).toBe(0)
    expect(s.summary.byClass.ZERO_DECIMAL_CURRENCY).toBe(1)
    expect(s.summary.byClass.NO_JOURNAL).toBe(1)
    expect(s.summary.byClass.UNEXPECTED_SHAPE).toBe(1)
  })

  it("uses the currency exponent: a three-decimal currency multiplies by 1000", () => {
    const s = selectOpeningStockRepairCandidates([layer({ currency: "KWD", receivedValue: 5, remainingValue: 5, journalAmountMinor: 5 })], CUTOFF)
    expect(s.rows[0]).toMatchObject({ repairClass: "LEGACY_SUSPECT", exponent: 3, wouldBeReceivedValue: 5_000 })
  })

  it("reports per organisation and always carries the caveats", () => {
    const s = selectOpeningStockRepairCandidates(
      [layer({ orgId: "org-1", layerId: "l1" }), layer({ orgId: "org-1", layerId: "l2" }), layer({ orgId: "org-2", layerId: "l3", receivedValue: 10, remainingValue: 10, journalAmountMinor: 10 })],
      CUTOFF
    )
    expect(s.summary.legacySuspect).toBe(3)
    expect(s.summary.perOrganisation).toEqual([
      { orgId: "org-1", layers: 2, receivedDifferenceMinor: 19_800 },
      { orgId: "org-2", layers: 1, receivedDifferenceMinor: 990 },
    ])
    expect(s.summary.caveats.length).toBeGreaterThanOrEqual(4)
    expect(s.summary.caveats.join(" ")).toMatch(/accounting event/)
  })
})
