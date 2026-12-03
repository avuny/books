import { TaxErrorCode } from "@avuny/contracts"

/**
 * Pure effective-date rules for tax rates (SPEC section 6). Dates are `YYYY-MM-DD` strings, which
 * compare correctly as strings. `effectiveTo` is exclusive, null means open ended.
 */
export type RateWindow = {
  id: string
  rateBps: number
  effectiveFrom: string
  effectiveTo: string | null
}

/** The rate valid on `taxDate`: `from <= date` and (`to` is null or `date < to`). Ranges never overlap, so at most one matches. */
export function pickEffectiveRate<T extends RateWindow>(rates: readonly T[], taxDate: string): T | null {
  return rates.find((r) => r.effectiveFrom <= taxDate && (r.effectiveTo === null || taxDate < r.effectiveTo)) ?? null
}

const intersects = (a: RateWindow | { effectiveFrom: string; effectiveTo: string | null }, b: { effectiveFrom: string; effectiveTo: string | null }) =>
  (a.effectiveTo === null || b.effectiveFrom < a.effectiveTo) && (b.effectiveTo === null || a.effectiveFrom < b.effectiveTo)

export type RatePlan =
  | { ok: true; closeRateId: string | null; closeAt: string | null }
  | { ok: false; code: typeof TaxErrorCode.TAX_RATE_OVERLAP }

/**
 * Plans adding a rate row. A new open-ended row after the current open-ended one closes it at the new start,
 * in the same transaction (T5). Anything else that overlaps an existing row is refused: a used row is never
 * edited, and splitting a row is a correction for a person to make with explicit new rows.
 */
export function planRateInsert(
  existing: readonly RateWindow[],
  next: { effectiveFrom: string; effectiveTo: string | null }
): RatePlan {
  if (next.effectiveTo !== null && next.effectiveTo <= next.effectiveFrom) return { ok: false, code: TaxErrorCode.TAX_RATE_OVERLAP }
  const hits = existing.filter((r) => intersects(r, next))
  if (hits.length === 0) return { ok: true, closeRateId: null, closeAt: null }
  const only = hits[0]
  if (hits.length === 1 && only && only.effectiveTo === null && next.effectiveTo === null && next.effectiveFrom > only.effectiveFrom) {
    return { ok: true, closeRateId: only.id, closeAt: next.effectiveFrom }
  }
  return { ok: false, code: TaxErrorCode.TAX_RATE_OVERLAP }
}
