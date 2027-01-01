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
  /** Created before the cutoff window, value equals its journal: the shape the exponent-0 posting wrote. */
  | "LEGACY_SUSPECT"
  /** Created before the cutoff window, value equals journal x 10^exponent: already multiplied once. */
  | "LEGACY_ALREADY_MULTIPLIED"
  /**
   * Created inside the window before the cutoff: the old code and the fixed code were both live, so the row's
   * creation time cannot say which one wrote it. Excluded from the candidates and named, never guessed.
   */
  | "AMBIGUOUS_AT_CUTOFF"
  /** Created at or after the cutoff: written by the fixed posting, and NOT distinguishable by journal equality. */
  | "POST_FIX"
  | "NO_JOURNAL"
  | "ZERO_DECIMAL_CURRENCY"
  /**
   * No cutoff was given, so the row cannot be placed on either side of the fix. Journal equality would call it
   * legacy and would be wrong for every row the fixed posting wrote, so it is neither a candidate nor a verdict.
   */
  | "UNDETERMINED"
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
  /** The half-open window before the cutoff whose rows are excluded as ambiguous, in minutes. */
  cutoffWindowMinutes: number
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
  "Rows created inside the window before the cutoff are excluded as ambiguous: the old and the fixed code were both live, so their creation time cannot say which one wrote them.",
  "A layer-only change makes the layer disagree with its journal, allocations and delivery costs, so the stock reconciliation would report a mismatch it cannot explain.",
  "Restating posted money is an accounting event: journals, allocations and delivery costs need a decision before any layer is written.",
]

/** Default half-open window before the cutoff treated as ambiguous, in minutes. */
export const DEFAULT_CUTOFF_WINDOW_MINUTES = 60

/**
 * Classifies opening layers against the cutoff.
 *
 * `cutoff` is the ISO timestamp when the fixed posting reached the environment. With no cutoff the caller gets
 * no candidate count at all: the classes that depend on it are reported as unknown rather than assumed.
 *
 * `options.cutoffWindowMinutes` widens the exclusion backwards: a row created within that window before the
 * cutoff is `AMBIGUOUS_AT_CUTOFF`, because a deploy is not instantaneous and the old and new code can both have
 * written opening layers in the minutes around it. Such a row is never counted as a candidate.
 */
export function selectOpeningStockRepairCandidates(
  rows: readonly OpeningLayerRow[],
  cutoff: string | null,
  options: { cutoffWindowMinutes?: number } = {}
): RepairSelection {
  const windowMinutes = options.cutoffWindowMinutes ?? DEFAULT_CUTOFF_WINDOW_MINUTES
  if (!Number.isFinite(windowMinutes) || windowMinutes < 0) {
    throw new Error(`cutoffWindowMinutes must be a non-negative number of minutes: ${windowMinutes}`)
  }
  const windowMs = windowMinutes * 60_000
  const byClass: Record<RepairClass, number> = {
    LEGACY_SUSPECT: 0,
    LEGACY_ALREADY_MULTIPLIED: 0,
    AMBIGUOUS_AT_CUTOFF: 0,
    POST_FIX: 0,
    NO_JOURNAL: 0,
    ZERO_DECIMAL_CURRENCY: 0,
    UNDETERMINED: 0,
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
    else if (cutoffMs !== null && createdMs >= cutoffMs - windowMs) repairClass = "AMBIGUOUS_AT_CUTOFF"
    else if (cutoffMs === null) repairClass = "UNDETERMINED"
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
      cutoffWindowMinutes: windowMinutes,
      caveats: cutoff === null ? ["No cutoff given, so no row is called legacy and no total is offered.", ...CAVEATS] : CAVEATS,
    },
  }
}

/**
 * The dry run's candidate list, written to a file so an apply can be bound to exactly these rows (#2094).
 *
 * The digest covers every row's identity and before-value, so a manifest cannot be edited by hand without the
 * check noticing, and a fresh read that disagrees with it refuses instead of writing.
 */
export interface RepairManifestRow {
  orgId: string
  layerId: string
  receivedValue: number
  remainingValue: number
  journalAmountMinor: number
  wouldBeReceivedValue: number
  wouldBeRemainingValue: number
}

export interface RepairManifest {
  version: 1
  cutoff: string
  cutoffWindowMinutes: number
  digest: string
  rows: RepairManifestRow[]
}

/** FNV-1a over the canonical row lines. Deterministic, dependency-free, and enough to detect drift. */
const digestOf = (lines: readonly string[]): string => {
  let hash = 0x811c9dc5
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 1) {
      hash ^= line.charCodeAt(i)
      hash = Math.imul(hash, 0x01000193) >>> 0
    }
    hash ^= 0x0a
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, "0")
}

const rowLine = (r: RepairManifestRow): string =>
  [r.orgId, r.layerId, r.receivedValue, r.remainingValue, r.journalAmountMinor, r.wouldBeReceivedValue, r.wouldBeRemainingValue].join("|")

/**
 * Builds the manifest for a selection. Refuses when the selection had no cutoff, because a manifest without a
 * cutoff names rows it cannot defend.
 */
export function buildRepairManifest(selection: RepairSelection): RepairManifest {
  if (selection.cutoff === null) {
    throw new Error("refused: a manifest needs a cutoff, otherwise the rows it lists cannot be told from post-fix rows")
  }
  const rows: RepairManifestRow[] = selection.rows
    .filter((r) => r.repairClass === "LEGACY_SUSPECT" && r.journalAmountMinor !== null)
    .map((r) => ({
      orgId: r.orgId,
      layerId: r.layerId,
      receivedValue: r.receivedValue,
      remainingValue: r.remainingValue,
      journalAmountMinor: r.journalAmountMinor as number,
      wouldBeReceivedValue: r.wouldBeReceivedValue,
      wouldBeRemainingValue: r.wouldBeRemainingValue,
    }))
    .sort((a, b) => rowLine(a).localeCompare(rowLine(b)))
  return {
    version: 1,
    cutoff: selection.cutoff,
    cutoffWindowMinutes: selection.summary.cutoffWindowMinutes,
    digest: digestOf(rows.map(rowLine)),
    rows,
  }
}

export interface ManifestVerification {
  /** True only when the fresh read matches the manifest row for row. */
  ok: boolean
  digestMatches: boolean
  /** Rows in the manifest that the fresh read no longer lists as candidates, with why. */
  missing: { layerId: string; reason: string }[]
  /** Rows the fresh read calls candidates that the manifest does not carry. */
  extra: { layerId: string; reason: string }[]
  /** Rows present in both whose before-values or repair target moved. */
  drifted: { layerId: string; field: string; manifest: number; fresh: number }[]
  reasons: string[]
}

/**
 * Binds a manifest to a fresh read of the same population. Any difference refuses: a row that moved between the
 * dry run and the apply is a row whose before-value is no longer what a reviewer saw.
 */
export function verifyRepairManifest(manifest: RepairManifest, fresh: RepairSelection): ManifestVerification {
  const reasons: string[] = []
  const missing: ManifestVerification["missing"] = []
  const extra: ManifestVerification["extra"] = []
  const drifted: ManifestVerification["drifted"] = []

  if (fresh.cutoff === null) {
    reasons.push("the fresh read has no cutoff, so it cannot be compared with the manifest")
  } else if (fresh.cutoff !== manifest.cutoff) {
    reasons.push(`cutoff moved: manifest ${manifest.cutoff}, fresh ${fresh.cutoff}`)
  }
  if (fresh.summary.cutoffWindowMinutes !== manifest.cutoffWindowMinutes) {
    reasons.push(`cutoff window moved: manifest ${manifest.cutoffWindowMinutes}m, fresh ${fresh.summary.cutoffWindowMinutes}m`)
  }

  const freshRows = new Map<string, RepairCandidate>()
  for (const r of fresh.rows) freshRows.set(`${r.orgId}:${r.layerId}`, r)
  const manifestRows = new Map<string, RepairManifestRow>()
  for (const r of manifest.rows) manifestRows.set(`${r.orgId}:${r.layerId}`, r)

  for (const [key, m] of manifestRows) {
    const f = freshRows.get(key)
    if (!f) {
      missing.push({ layerId: m.layerId, reason: "row not returned by the fresh read" })
      continue
    }
    if (f.repairClass !== "LEGACY_SUSPECT") {
      missing.push({ layerId: m.layerId, reason: `row is now ${f.repairClass}` })
      continue
    }
    if (f.receivedValue !== m.receivedValue) drifted.push({ layerId: m.layerId, field: "receivedValue", manifest: m.receivedValue, fresh: f.receivedValue })
    if (f.remainingValue !== m.remainingValue) drifted.push({ layerId: m.layerId, field: "remainingValue", manifest: m.remainingValue, fresh: f.remainingValue })
    if (f.journalAmountMinor !== m.journalAmountMinor) drifted.push({ layerId: m.layerId, field: "journalAmountMinor", manifest: m.journalAmountMinor, fresh: f.journalAmountMinor ?? -1 })
    if (f.wouldBeReceivedValue !== m.wouldBeReceivedValue) drifted.push({ layerId: m.layerId, field: "wouldBeReceivedValue", manifest: m.wouldBeReceivedValue, fresh: f.wouldBeReceivedValue })
    if (f.wouldBeRemainingValue !== m.wouldBeRemainingValue) drifted.push({ layerId: m.layerId, field: "wouldBeRemainingValue", manifest: m.wouldBeRemainingValue, fresh: f.wouldBeRemainingValue })
  }
  for (const [key, f] of freshRows) {
    if (f.repairClass !== "LEGACY_SUSPECT" || manifestRows.has(key)) continue
    extra.push({ layerId: f.layerId, reason: "candidate appeared after the dry run" })
  }

  const digestMatches = digestOf(manifest.rows.map(rowLine)) === manifest.digest
  if (!digestMatches) reasons.push("the manifest's own digest does not match its rows: it was edited after it was written")
  if (missing.length > 0) reasons.push(`${missing.length} row(s) the manifest lists are no longer candidates`)
  if (extra.length > 0) reasons.push(`${extra.length} candidate(s) appeared that the manifest does not carry`)
  if (drifted.length > 0) reasons.push(`${drifted.length} before-value(s) moved since the dry run`)

  return { ok: reasons.length === 0, digestMatches, missing, extra, drifted, reasons }
}
