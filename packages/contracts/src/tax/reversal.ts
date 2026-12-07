import type { TaxBehavior } from "./constants.js"

/**
 * Credit note and return reversal (T9, docs/modules/tax/ACCOUNTING.md section 3). A credit note never recalculates tax:
 * it takes the snapshot rows of the original document and credits the same share of each one, so the rate, the code and
 * the rate version stay those of the original. Pure integer arithmetic, no floats.
 */

export interface OriginalTaxRow {
  lineId: string
  position: number
  taxCodeId: string
  rateVersionId: string | null
  rateBps: number
  behavior: TaxBehavior
  baseMinor: bigint
  taxMinor: bigint
  recoverable: boolean
}

/** A reversed row: same identity as the original, base and tax scaled to the credited share. */
export type ReversedTaxRow = OriginalTaxRow

const divRoundHalfUp = (num: bigint, den: bigint): bigint => (num * 2n + den) / (den * 2n)

/**
 * Splits `total` across `weights` in proportion, largest remainder first, so the parts always add up to `total`.
 * Ties go to the earlier row. All weights zero gives all zero.
 */
export function allocateProportional(total: bigint, weights: readonly bigint[]): bigint[] {
  const sum = weights.reduce((s, w) => s + w, 0n)
  if (sum <= 0n || total === 0n) return weights.map(() => 0n)
  const floors = weights.map((w) => (total * w) / sum)
  let left = total - floors.reduce((s, f) => s + f, 0n)
  const order = weights
    .map((w, i) => ({ i, rem: (total * w) % sum }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1))
  const out = [...floors]
  for (const { i } of order) {
    if (left <= 0n) break
    out[i] = (out[i] ?? 0n) + 1n
    left -= 1n
  }
  return out
}

/**
 * Credits `creditTaxMinor` of tax and `creditNetMinor` of net against the original snapshot. The original rows must be
 * those of the document being corrected. Withheld components are not part of a credit note posting (the journal
 * reverses revenue and tax only), so they are left out. A credit of the whole document returns every row unchanged.
 * Amounts stay positive: the reports count a credit document type against its period (`taxReportSign`), so the
 * stored row is the credited share and the sign is applied once, at report time.
 */
export function reverseTaxSnapshot(
  original: readonly OriginalTaxRow[],
  originalNetMinor: bigint,
  creditNetMinor: bigint,
  creditTaxMinor: bigint
): ReversedTaxRow[] {
  const rows = original.filter((r) => r.behavior !== "WITHHELD")
  const taxParts = allocateProportional(
    creditTaxMinor,
    rows.map((r) => (r.taxMinor < 0n ? -r.taxMinor : r.taxMinor))
  )
  return rows.map((r, i) => ({
    ...r,
    baseMinor: originalNetMinor > 0n ? divRoundHalfUp(r.baseMinor * creditNetMinor, originalNetMinor) : 0n,
    taxMinor: taxParts[i] ?? 0n,
  }))
}

/**
 * Credits one document line (supplier credit notes are priced per bill line). Cumulative-difference rounding:
 * this credit is the half-up share for (prior credited net + this credit) minus what earlier credits already
 * took, so partial credits of one line always sum to the original tax exactly (33/33/34 of net 100 / tax 14
 * credits 5+4+5, never 5+5+5). `priorCreditedTaxMinor` is the tax earlier POSTED credits actually took, so a
 * line already over-credited by independent rounding is corrected on the next credit instead of compounding.
 * Withheld components are left out. `recoverableMinor` and `nonRecoverableMinor` split the credited tax by
 * what the original recorded: the first reverses input tax, the second reverses the expense it was booked to (T10).
 */
export function reverseLineTax(
  original: readonly OriginalTaxRow[],
  originalNetMinor: bigint,
  creditNetMinor: bigint,
  prior: { priorCreditNetMinor?: bigint; priorCreditedTaxMinor?: bigint } = {}
): { rows: ReversedTaxRow[]; recoverableMinor: bigint; nonRecoverableMinor: bigint } {
  const priorNet = prior.priorCreditNetMinor ?? 0n
  const cumulativeNet = priorNet + creditNetMinor > originalNetMinor ? originalNetMinor : priorNet + creditNetMinor
  const scale = (amount: bigint, net: bigint) => (originalNetMinor > 0n ? divRoundHalfUp(amount * net, originalNetMinor) : 0n)
  const source = original.filter((r) => r.behavior !== "WITHHELD")
  // Earlier tax actually taken, allocated across rows by their original tax so the split stays deterministic.
  const priorTaxParts =
    prior.priorCreditedTaxMinor === undefined
      ? source.map((r) => scale(r.taxMinor, priorNet))
      : allocateProportional(
          prior.priorCreditedTaxMinor,
          source.map((r) => (r.taxMinor < 0n ? -r.taxMinor : r.taxMinor))
        )
  const rows = source.map((r, i) => {
    const tax = scale(r.taxMinor, cumulativeNet) - (priorTaxParts[i] ?? 0n)
    const base = scale(r.baseMinor, cumulativeNet) - scale(r.baseMinor, priorNet)
    return { ...r, baseMinor: base > 0n ? base : 0n, taxMinor: tax > 0n ? tax : 0n }
  })
  let recoverableMinor = 0n
  let nonRecoverableMinor = 0n
  for (const r of rows) {
    if (r.recoverable) recoverableMinor += r.taxMinor
    else nonRecoverableMinor += r.taxMinor
  }
  return { rows, recoverableMinor, nonRecoverableMinor }
}
