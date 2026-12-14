/**
 * Day counts are INTEGER half-day units. One unit is half a working day:
 * a full day is 2, a half day is 1, two and a half days is 5. The server
 * computes every count with the shared holiday / weekly-off resolver
 * (attendance R6, SPEC §4 R2); the web never counts working days itself
 * and never does float arithmetic on days — it only adds, subtracts and
 * formats integers. Dividing an integer by 2 is exact in binary, so
 * formatting a half-day count can never produce 0.30000000000000004.
 */

/** Integer count of half-days: 1 unit = half a working day. */
export type HalfDayUnits = number

export function halfUnitsToDays(halfUnits: HalfDayUnits): number {
  return halfUnits / 2
}

export function daysToHalfUnits(days: number): HalfDayUnits {
  return Math.round(days * 2)
}

export function addHalfUnits(
  a: HalfDayUnits,
  b: HalfDayUnits,
): HalfDayUnits {
  return a + b
}

export function subtractHalfUnits(
  a: HalfDayUnits,
  b: HalfDayUnits,
): HalfDayUnits {
  return a - b
}

export function isWholeDays(halfUnits: HalfDayUnits): boolean {
  return halfUnits % 2 === 0
}

/** Locale-aware display of an integer half-day count ("2.5", "٢٫٥"). */
export function formatLeaveDays(
  halfUnits: HalfDayUnits,
  locale: string,
): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    halfUnitsToDays(halfUnits),
  )
}

/**
 * Parse the adjustment input ("2", "2.5", "-1.5") into integer half-day
 * units. Returns null when the text is not a whole or half number.
 * Only the adjustment form uses this; every other count comes from the
 * server already in half-day units.
 */
export function parseHalfUnits(text: string): HalfDayUnits | null {
  const trimmed = text.trim()
  if (!/^-?\d+(\.5)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 2)
}
