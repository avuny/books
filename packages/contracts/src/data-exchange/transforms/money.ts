import { parseDecimalText, toMinorUnitsText, type NumberFormat } from "./number.js"

/**
 * The import boundary for money (owner decision 2026-12-01): a person types major currency units ("5" is 5.00,
 * "5.25", "125.75"), storage and every service stay in integer minor units. This is the one place that converts.
 *
 * - "amount": a sum of money (debit, unit price, discount, document total). Result is an integer in minor units,
 *   rounded half up (away from zero) to the currency's precision. The rounding is reported.
 * - "rate": a cost or price per unit. Result is minor units per unit as a decimal, exact up to 6 places, because
 *   a unit can cost less than one minor unit (0.125 per piece is 12.5 minor units, and the line value rounds once).
 *
 * `exponent` is the currency's minor unit exponent (2 for EGP and USD, 0 for JPY, 3 for KWD).
 */
export type MoneyKind = "amount" | "rate"

export const RATE_MAX_PLACES = 6

export type MoneyResult = { ok: true; value: string; rounded: boolean } | { ok: false }

/** Digits of `dec` after the decimal point that are non-zero beyond `places`. */
const hasDigitsBeyond = (dec: string, places: number) => {
  const frac = dec.split(".")[1] ?? ""
  return frac.slice(places).replace(/0/g, "") !== ""
}

export function majorToMinorText(raw: string, kind: MoneyKind, exponent: number, fmt: NumberFormat): MoneyResult {
  const dec = parseDecimalText(raw, fmt)
  if (dec === null || !/^-?\d+(\.\d+)?$/.test(dec)) return { ok: false }
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 6) return { ok: false }
  if (kind === "amount") {
    return { ok: true, value: toMinorUnitsText(dec, exponent), rounded: hasDigitsBeyond(dec, exponent) }
  }
  const scaled = toMinorUnitsText(dec, exponent + RATE_MAX_PLACES)
  const neg = scaled.startsWith("-")
  const digits = (neg ? scaled.slice(1) : scaled).padStart(RATE_MAX_PLACES + 1, "0")
  const int = digits.slice(0, digits.length - RATE_MAX_PLACES)
  const frac = digits.slice(digits.length - RATE_MAX_PLACES).replace(/0+$/, "")
  const out = frac ? `${int}.${frac}` : int
  return { ok: true, value: neg && out !== "0" ? `-${out}` : out, rounded: hasDigitsBeyond(dec, exponent + RATE_MAX_PLACES) }
}
