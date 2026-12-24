import { describe, expect, it } from "vitest"
import { planOpeningStockValueRepair, type OpeningLayerRow } from "./opening-stock-value-repair.js"

const layer = (o: Partial<OpeningLayerRow> = {}): OpeningLayerRow => ({
  orgId: "org-1",
  layerId: "layer-1",
  sourceId: "src-1",
  currency: "USD",
  receivedValue: 100,
  remainingValue: 90,
  journalAmountMinor: 100,
  ...o,
})

describe("planOpeningStockValueRepair", () => {
  it("multiplies an unrepaired two-decimal layer by 100 and reports the difference", () => {
    const plan = planOpeningStockValueRepair([layer()])
    expect(plan.summary.eligibleLayers).toBe(1)
    expect(plan.summary.organisations).toBe(1)
    expect(plan.rows[0]).toMatchObject({ exponent: 2, receivedBefore: 100, receivedAfter: 10_000, remainingBefore: 90, remainingAfter: 9_000, eligible: true })
    expect(plan.summary.receivedDifferenceMinor).toBe(9_900)
    expect(plan.summary.remainingDifferenceMinor).toBe(8_910)
  })

  it("skips a layer that already carries the repaired value, so a second run is a no-op", () => {
    const plan = planOpeningStockValueRepair([layer({ receivedValue: 10_000, remainingValue: 9_000 })])
    expect(plan.summary.eligibleLayers).toBe(0)
    expect(plan.summary.skipped.ALREADY_REPAIRED).toBe(1)
    expect(plan.summary.receivedDifferenceMinor).toBe(0)
  })

  it("skips a zero-decimal currency: it was never wrong", () => {
    const plan = planOpeningStockValueRepair([layer({ currency: "JPY", receivedValue: 100 })])
    expect(plan.summary.eligibleLayers).toBe(0)
    expect(plan.summary.skipped.ZERO_DECIMAL_CURRENCY).toBe(1)
  })

  it("uses the currency of the layer, not a constant: a three-decimal currency multiplies by 1000", () => {
    const plan = planOpeningStockValueRepair([layer({ currency: "KWD", receivedValue: 5, remainingValue: 5, journalAmountMinor: 5 })])
    expect(plan.rows[0]).toMatchObject({ exponent: 3, receivedAfter: 5_000, eligible: true })
  })

  it("skips a layer with no journal witness rather than guessing", () => {
    const plan = planOpeningStockValueRepair([layer({ journalAmountMinor: null })])
    expect(plan.summary.eligibleLayers).toBe(0)
    expect(plan.summary.skipped.NO_JOURNAL).toBe(1)
  })

  it("skips a layer whose value does not match its posting at all", () => {
    const plan = planOpeningStockValueRepair([layer({ receivedValue: 250, journalAmountMinor: 100 })])
    expect(plan.summary.eligibleLayers).toBe(0)
    expect(plan.summary.skipped.UNEXPECTED_SHAPE).toBe(1)
  })

  it("reports per organisation, so one tenant cannot hide inside the total", () => {
    const plan = planOpeningStockValueRepair([
      layer({ orgId: "org-1", layerId: "l1" }),
      layer({ orgId: "org-1", layerId: "l2" }),
      layer({ orgId: "org-2", layerId: "l3", receivedValue: 10, remainingValue: 10, journalAmountMinor: 10 }),
    ])
    expect(plan.summary.eligibleLayers).toBe(3)
    expect(plan.summary.organisations).toBe(2)
    expect(plan.summary.perOrganisation).toEqual([
      { orgId: "org-1", layers: 2, receivedDifferenceMinor: 19_800 },
      { orgId: "org-2", layers: 1, receivedDifferenceMinor: 990 },
    ])
  })
})
