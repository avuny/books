/**
 * Exact display formatting for report figures. Counts, half-units
 * and basis points travel as integers (contracts R1); formatting
 * here never introduces a float into a stored or compared value —
 * the only division is for the human-readable string.
 */

/**
 * Leave days from exact half-units (days = halfUnits / 2,
 * D-REP-11): 5 half-units render as "2.5", 4 as "2". No money
 * conversion and no journal (D-HR-26).
 */
export function formatHalfUnits(halfUnits: number): string {
  const whole = Math.trunc(halfUnits / 2)
  return halfUnits % 2 === 0 ? String(whole) : `${whole}.5`
}

/**
 * A rate from exact basis points (10000 = 100%): 1234 renders as
 * "12.34%". Null (zero denominator, D-REP-9) renders as an em dash,
 * never a fabricated zero percent.
 */
export function formatBasisPoints(basisPoints: number | null): string {
  if (basisPoints === null) return "—"
  const whole = Math.trunc(basisPoints / 100)
  const fraction = String(Math.abs(basisPoints % 100)).padStart(2, "0")
  return `${whole}.${fraction}%`
}

/**
 * Money minor units as an exact integer string per currency, never
 * converted (SPEC R2). Display only; payroll cost returns no
 * figures in v1 (D-REP-1), so this serves the future shape.
 */
export function formatAmountMinor(
  amountMinor: string,
  currency: string,
): string {
  return `${amountMinor} ${currency}`
}

/**
 * Bar width share in whole percent for the accessible chart view,
 * bounded 0..100. Widths only; the exact value is always printed
 * as text beside the bar.
 */
export function barSharePercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0
  return Math.min(100, Math.round((value / max) * 100))
}
