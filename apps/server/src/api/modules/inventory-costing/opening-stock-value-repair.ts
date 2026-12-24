import { currencyMinorUnitExponent } from "@avuny/contracts/accounting"

/**
 * Candidate selection for an opening stock cost layer repair (#2094). DRY RUN PREPARATION ONLY.
 *
 * The posting computed the line value with an exponent of 0, so a layer for a two-decimal currency holds
 * 100x too little. Correcting the code (#2096) fixes new postings only.
 *
 * ## Why there is no apply path here
 *
 * The first version of this module used one witness: a layer whose value equals its posting's journal amount
 * is unrepaired. That is not sufficient, and the review that caught it is right:
 *
 * - Once #2096 writes correct opening layers, a CORRECT layer also equals its journal amount. Journal equality
 *   alone cannot tell a legacy 100x-small layer from a correct one.
 * - A layer-only repair makes the layer disagree with its own journal, allocations and delivery costs, which
 *   breaks the reconciliation that exists to prove the ledger. Correcting the layer in isolation would create
 *   a second inconsistency in place of the first.
 *
 * So this module now classifies candidates against a CUTOFF (the moment the fixed posting reached the
 * environment) and reports the accounting consequence, and the CLI refuses to write. A defensible repair needs
 * a basis this module does not have yet:
 *
 * - selection anchored in the posting path or the cutoff, never in journal equality alone;
 * - exact row-level agreement between the rows a dry run listed and the rows an apply would touch, with a
 *   refusal if any row's before-value moved in between;
 * - a decision on journals, allocations and delivery costs, because a restatement of posted money is an
 *   accounting event, not an UPDATE.
 */

/** One opening stock cost layer, as the CLI reads it. */
export interface OpeningLayerRow {
  orgId: string
  layerId: string
  /** The posting this layer belongs to (the stock movement's source id). */
  sourceId: string
  /** Organization currency of the layer. */
  currency: string
  /** Value currently stored on the layer, in minor units. */
  receivedValue: number
  remainingValue: number
  /** Amount the posting's journal entry holds for this source, in minor units. Null when there is none. */
  journalAmountMinor: number | null
  /** When the layer row was created, ISO 8601. The cutoff is compared against this. */
  createdAt: string
}

export type RepairClass =
  /** Created before the cutoff, value equals its journal: the shape the exponent-0 posting wrote. */
  | "LEGACY_SUSPECT"
  /** Created before the cutoff, value equals journal x 10^exponent: already multiplied once. */
  | "LEGACY_ALREADY_MULTIPLIED"
  /** Created at or after the cutoff: written by the fixed posting, and NOT distinguishable by journal equality. */
  | "POST_FIX"
  | "NO_JOURNAL"
  | "ZERO_DECIMAL_CURRENCY"
  | "UNEXPECTED_SHAPE"

export interface RepairCandidate {
  orgId: string
  layerId: string
  exponent: number
  receivedValue: number
  remainingValue: number
  journalAmountMinor: number | null
  createdAt: string
  repairClass: RepairClass
  /** The value the repair would write for this row, for the dry run's arithmetic only. Nothing writes it. */
  wouldBeReceivedValue: number
  wouldBeRemainingValue: number
}

export interface RepairSelectionSummary {
  /** Rows read from the database. */
  layersSeen: number
  /** Rows that look like the legacy defect: pre-cutoff and equal to their journal. The candidate set, not a verdict. */
  legacySuspect: number
  organisationsWithSuspects: number
  /** The value difference a repair would produce across the suspect rows, in minor units. */
  receivedDifferenceMinor: number
  remainingDifferenceMinor: number
  perOrganisation: { orgId: string; layers: number; receivedDifferenceMinor: number }[]
  byClass: Record<RepairClass, number>
  /**
   * Stated in the output so no reader mistakes this for a repair list: the same rows a repair would touch are
   * also the rows a post-fix correct layer resembles, and the ledger consequence of touching layers alone.
   */
  caveats: string[]
}

export interface RepairSelection {
  cutoff: string | null
  rows: RepairCandidate[]
  summary: RepairSelectionSummary
}

const pow10 = (exponent: number): number => 10 ** exponent

const CAVEATS = [
  "Journal equality does not identify the defect on its own: a layer written by the fixed posting also equals its journal amount.",
  "Without a cutoff this output cannot separate legacy rows from post-fix rows, and it says so instead of guessing.",
  "A layer-only change makes the layer disagree with its journal, allocations and delivery costs, so the stock reconciliation would report a mismatch it cannot explain.",
  "Restating posted money is an accounting event: journals, allocations and delivery costs need a decision before any layer is written.",
]

/**
 * Classifies opening layers against the cutoff.
 *
 * `cutoff` is the ISO timestamp when the fixed posting reached the environment. With no cutoff the caller gets
 * no candidate count at all: the classes that depend on it are reported as unknown rather than assumed.
 */
export function selectOpeningStockRepairCandidates(rows: readonly OpeningLayerRow[], cutoff: string | null): RepairSelection {
  const byClass: Record<RepairClass, number> = {
    LEGACY_SUSPECT: 0,
    LEGACY_ALREADY_MULTIPLIED: 0,
    POST_FIX: 0,
    NO_JOURNAL: 0,
    ZERO_DECIMAL_CURRENCY: 0,
    UNEXPECTED_SHAPE: 0,
  }
  const out: RepairCandidate[] = []
  const perOrg = new Map<string, { layers: number; receivedDifferenceMinor: number }>()
  let receivedDifferenceMinor = 0
  let remainingDifferenceMinor = 0
  let legacySuspect = 0
  const cutoffMs = cutoff === null ? null : Date.parse(cutoff)
  if (cutoff !== null && Number.isNaN(cutoffMs)) throw new Error(`cutoff is not an ISO timestamp: ${cutoff}`)

  for (const row of rows) {
    const exponent = currencyMinorUnitExponent(row.currency)
    const factor = pow10(exponent)
    const createdMs = Date.parse(row.createdAt)
    let repairClass: RepairClass
    if (exponent <= 0) repairClass = "ZERO_DECIMAL_CURRENCY"
    else if (row.journalAmountMinor === null) repairClass = "NO_JOURNAL"
    else if (Number.isNaN(createdMs)) repairClass = "UNEXPECTED_SHAPE"
    else if (cutoffMs !== null && createdMs >= cutoffMs) repairClass = "POST_FIX"
    else if (row.receivedValue === row.journalAmountMinor * factor) repairClass = "LEGACY_ALREADY_MULTIPLIED"
    else if (row.receivedValue === row.journalAmountMinor) repairClass = "LEGACY_SUSPECT"
    else repairClass = "UNEXPECTED_SHAPE"

    byClass[repairClass] += 1
    const candidate: RepairCandidate = {
      orgId: row.orgId,
      layerId: row.layerId,
      exponent,
      receivedValue: row.receivedValue,
      remainingValue: row.remainingValue,
      journalAmountMinor: row.journalAmountMinor,
      createdAt: row.createdAt,
      repairClass,
      wouldBeReceivedValue: row.receivedValue * factor,
      wouldBeRemainingValue: row.remainingValue * factor,
    }
    out.push(candidate)
    if (repairClass !== "LEGACY_SUSPECT") continue

    legacySuspect += 1
    const delta = candidate.wouldBeReceivedValue - row.receivedValue
    receivedDifferenceMinor += delta
    remainingDifferenceMinor += candidate.wouldBeRemainingValue - row.remainingValue
    const org = perOrg.get(row.orgId) ?? { layers: 0, receivedDifferenceMinor: 0 }
    org.layers += 1
    org.receivedDifferenceMinor += delta
    perOrg.set(row.orgId, org)
  }

  return {
    cutoff,
    rows: out,
    summary: {
      layersSeen: rows.length,
      legacySuspect,
      organisationsWithSuspects: perOrg.size,
      receivedDifferenceMinor,
      remainingDifferenceMinor,
      perOrganisation: [...perOrg.entries()]
        .map(([orgId, v]) => ({ orgId, ...v }))
        .sort((a, b) => b.receivedDifferenceMinor - a.receivedDifferenceMinor),
      byClass,
      caveats: cutoff === null ? ["No cutoff given, so no row is called legacy and no total is offered.", ...CAVEATS] : CAVEATS,
    },
  }
}
