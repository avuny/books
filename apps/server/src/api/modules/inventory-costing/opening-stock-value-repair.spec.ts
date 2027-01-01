import { describe, expect, it } from "vitest"
import {
  buildRepairManifest,
  selectOpeningStockRepairCandidates,
  verifyRepairManifest,
  type OpeningLayerRow,
} from "./opening-stock-value-repair.js"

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
    // journal equality alone would call this row legacy and be wrong for every post-fix row: it is neither.
    expect(s.summary.byClass.UNDETERMINED).toBe(1)
    expect(s.rows[0]!.repairClass).toBe("UNDETERMINED")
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

describe("the window before the cutoff", () => {
  it("excludes a row created inside the window as ambiguous instead of calling it legacy", () => {
    const s = selectOpeningStockRepairCandidates([layer({ createdAt: "2026-12-24T00:30:00.000Z" })], CUTOFF)
    expect(s.summary.legacySuspect).toBe(0)
    expect(s.summary.byClass.AMBIGUOUS_AT_CUTOFF).toBe(1)
    expect(s.summary.receivedDifferenceMinor).toBe(0)
    expect(s.summary.cutoffWindowMinutes).toBe(60)
  })

  it("still counts a row created before the window, and honours a wider window", () => {
    const row = layer({ createdAt: "2026-12-23T22:30:00.000Z" })
    expect(selectOpeningStockRepairCandidates([row], CUTOFF).summary.legacySuspect).toBe(1)
    expect(selectOpeningStockRepairCandidates([row], CUTOFF, { cutoffWindowMinutes: 180 }).summary.byClass.AMBIGUOUS_AT_CUTOFF).toBe(1)
  })

  it("refuses a negative or unreadable window", () => {
    expect(() => selectOpeningStockRepairCandidates([layer()], CUTOFF, { cutoffWindowMinutes: -1 })).toThrow(/non-negative/)
    expect(() => selectOpeningStockRepairCandidates([layer()], CUTOFF, { cutoffWindowMinutes: Number.NaN })).toThrow(/non-negative/)
  })
})

describe("manifest binding", () => {
  const selection = () => selectOpeningStockRepairCandidates([layer({ orgId: "org-1" }), layer({ orgId: "org-2", layerId: "layer-2" })], CUTOFF)

  it("carries every candidate with its before-values and a digest over them", () => {
    const m = buildRepairManifest(selection())
    expect(m.rows).toHaveLength(2)
    expect(m.rows[0]).toMatchObject({ receivedValue: 100, remainingValue: 90, journalAmountMinor: 100, wouldBeReceivedValue: 10_000 })
    expect(m.digest).toMatch(/^[0-9a-f]{8}$/)
    expect(m.cutoff).toBe(CUTOFF)
  })

  it("verifies clean against the same read", () => {
    const v = verifyRepairManifest(buildRepairManifest(selection()), selection())
    expect(v.ok).toBe(true)
    expect(v.reasons).toEqual([])
  })

  it("refuses when a before-value moved since the dry run", () => {
    const manifest = buildRepairManifest(selection())
    const moved = selectOpeningStockRepairCandidates(
      [layer({ orgId: "org-1", remainingValue: 80 }), layer({ orgId: "org-2", layerId: "layer-2" })],
      CUTOFF
    )
    const v = verifyRepairManifest(manifest, moved)
    expect(v.ok).toBe(false)
    expect(v.drifted).toEqual([
      { layerId: "layer-1", field: "remainingValue", manifest: 90, fresh: 80 },
      { layerId: "layer-1", field: "wouldBeRemainingValue", manifest: 9_000, fresh: 8_000 },
    ])
    expect(v.reasons.join(" ")).toMatch(/before-value/)
  })

  it("refuses when a candidate appeared after the dry run", () => {
    const manifest = buildRepairManifest(selection())
    const grown = selectOpeningStockRepairCandidates(
      [layer({ orgId: "org-1" }), layer({ orgId: "org-2", layerId: "layer-2" }), layer({ orgId: "org-3", layerId: "layer-3" })],
      CUTOFF
    )
    const v = verifyRepairManifest(manifest, grown)
    expect(v.ok).toBe(false)
    expect(v.extra).toEqual([{ layerId: "layer-3", reason: "candidate appeared after the dry run" }])
  })

  it("refuses when a row the manifest lists is no longer a candidate", () => {
    const manifest = buildRepairManifest(selection())
    const shrunk = selectOpeningStockRepairCandidates([layer({ orgId: "org-1" })], CUTOFF)
    const v = verifyRepairManifest(manifest, shrunk)
    expect(v.ok).toBe(false)
    expect(v.missing).toEqual([{ layerId: "layer-2", reason: "row not returned by the fresh read" }])
  })

  it("refuses a manifest whose rows were edited after it was written", () => {
    const manifest = buildRepairManifest(selection())
    const edited = { ...manifest, rows: manifest.rows.map((r, i) => (i === 0 ? { ...r, wouldBeReceivedValue: 1 } : r)) }
    const v = verifyRepairManifest(edited, selection())
    expect(v.digestMatches).toBe(false)
    expect(v.ok).toBe(false)
    expect(v.reasons.join(" ")).toMatch(/digest/)
  })

  it("refuses to build a manifest without a cutoff", () => {
    expect(() => buildRepairManifest(selectOpeningStockRepairCandidates([layer()], null))).toThrow(/needs a cutoff/)
  })

  it("refuses when the cutoff or the window moved between the dry run and the check", () => {
    const manifest = buildRepairManifest(selection())
    const other = selectOpeningStockRepairCandidates([layer({ orgId: "org-1" }), layer({ orgId: "org-2", layerId: "layer-2" })], "2026-12-24T00:30:00.000Z")
    const v = verifyRepairManifest(manifest, other)
    expect(v.ok).toBe(false)
    expect(v.reasons.join(" ")).toMatch(/cutoff moved/)
  })
})
