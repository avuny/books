import { currencyMinorUnitExponent } from "@avuny/contracts/accounting"

/**
 * Repair plan for opening stock cost layers written before #2094 (#2094).
 *
 * The posting computed the line value with an exponent of 0, so a layer for a two-decimal currency holds
 * 100x too little. Correcting the code fixes new postings only: the rows already written need a pass that
 * multiplies their value by `10^exponent`.
 *
 * This module is the judgment, kept pure so it can be tested without a database. The CLI
 * (`src/cli/repair-opening-stock-value.ts`) reads the rows, calls this, and writes only when told to.
 *
 * Idempotency comes from the data, not from a marker table: the posting wrote a journal entry with the same
 * (wrong) amount as the layer, so a layer whose value still equals its posting's journal amount is
 * unrepaired, and one whose value equals that amount times `10^exponent` is already repaired. Running the
 * repair twice therefore finds nothing eligible the second time. A layer with no journal entry is not
 * eligible at all: there is no second witness to compare against, and a repair must not guess.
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
}

export type RepairSkipReason = "NO_JOURNAL" | "ALREADY_REPAIRED" | "ZERO_DECIMAL_CURRENCY" | "UNEXPECTED_SHAPE"

export interface RepairPlanRow {
  orgId: string
  layerId: string
  exponent: number
  receivedBefore: number
  receivedAfter: number
  remainingBefore: number
  remainingAfter: number
  /** True when this row is written by an apply run. */
  eligible: boolean
  reason: RepairSkipReason | null
}

export interface RepairPlanSummary {
  /** Rows the apply run would write. */
  eligibleLayers: number
  /** Rows seen, eligible or not. */
  layersSeen: number
  organisations: number
  /** Value the repair would add, in minor units, across eligible rows. */
  receivedDifferenceMinor: number
  remainingDifferenceMinor: number
  /** Eligible rows per organization, so a large tenant cannot hide in a total. */
  perOrganisation: { orgId: string; layers: number; receivedDifferenceMinor: number }[]
  skipped: Record<RepairSkipReason, number>
}

export interface RepairPlan {
  rows: RepairPlanRow[]
  summary: RepairPlanSummary
}

const pow10 = (exponent: number): number => 10 ** exponent

/**
 * Builds the repair plan.
 *
 * A row is eligible only when all of these hold:
 * - the currency has a positive exponent (a zero-decimal currency was never wrong);
 * - the posting has a journal amount (a second witness of the same wrong number);
 * - the stored value equals that amount, so the row is unrepaired;
 * - multiplying it stays a safe integer, so the repair cannot silently lose precision.
 */
export function planOpeningStockValueRepair(rows: readonly OpeningLayerRow[]): RepairPlan {
  const out: RepairPlanRow[] = []
  const skipped: Record<RepairSkipReason, number> = {
    NO_JOURNAL: 0,
    ALREADY_REPAIRED: 0,
    ZERO_DECIMAL_CURRENCY: 0,
    UNEXPECTED_SHAPE: 0,
  }
  const perOrg = new Map<string, { layers: number; receivedDifferenceMinor: number }>()
  let receivedDifferenceMinor = 0
  let remainingDifferenceMinor = 0
  let eligibleLayers = 0

  for (const row of rows) {
    const exponent = currencyMinorUnitExponent(row.currency)
    const factor = pow10(exponent)
    const receivedAfter = row.receivedValue * factor
    const remainingAfter = row.remainingValue * factor
    const base = {
      orgId: row.orgId,
      layerId: row.layerId,
      exponent,
      receivedBefore: row.receivedValue,
      receivedAfter,
      remainingBefore: row.remainingValue,
      remainingAfter,
    }

    let reason: RepairSkipReason | null = null
    if (exponent <= 0) reason = "ZERO_DECIMAL_CURRENCY"
    else if (row.journalAmountMinor === null) reason = "NO_JOURNAL"
    else if (row.receivedValue === row.journalAmountMinor * factor) reason = "ALREADY_REPAIRED"
    else if (row.receivedValue !== row.journalAmountMinor) reason = "UNEXPECTED_SHAPE"
    else if (!Number.isSafeInteger(receivedAfter) || !Number.isSafeInteger(remainingAfter)) reason = "UNEXPECTED_SHAPE"

    if (reason) {
      skipped[reason] += 1
      out.push({ ...base, eligible: false, reason })
      continue
    }

    const receivedDelta = receivedAfter - row.receivedValue
    const remainingDelta = remainingAfter - row.remainingValue
    receivedDifferenceMinor += receivedDelta
    remainingDifferenceMinor += remainingDelta
    eligibleLayers += 1
    const org = perOrg.get(row.orgId) ?? { layers: 0, receivedDifferenceMinor: 0 }
    org.layers += 1
    org.receivedDifferenceMinor += receivedDelta
    perOrg.set(row.orgId, org)
    out.push({ ...base, eligible: true, reason: null })
  }

  return {
    rows: out,
    summary: {
      eligibleLayers,
      layersSeen: rows.length,
      organisations: perOrg.size,
      receivedDifferenceMinor,
      remainingDifferenceMinor,
      perOrganisation: [...perOrg.entries()]
        .map(([orgId, v]) => ({ orgId, ...v }))
        .sort((a, b) => b.receivedDifferenceMinor - a.receivedDifferenceMinor),
      skipped,
    },
  }
}
