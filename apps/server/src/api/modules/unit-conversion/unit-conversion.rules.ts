import {
  QUANTITY_SCALE,
  UNIT_CONVERSION_FACTOR_PATTERN,
  UnitConversionErrorCode,
  type UnitConversionErrorCode as Code,
  type UnitType,
} from "@avuny/contracts"
import { pass, reject, type RuleResult } from "../shared/rules.js"

const Err = UnitConversionErrorCode

export interface ConversionUnitRef {
  id: string
  type: UnitType
  isActive: boolean
}

/** Fits numeric(24, 12) and is strictly greater than zero. */
export function isValidFactor(value: string): boolean {
  return UNIT_CONVERSION_FACTOR_PATTERN.test(value) && /[1-9]/.test(value)
}

/** "0.010000000000" -> "0.01", "007" -> "7": makes numeric strings comparable. */
export function normalizeDecimal(value: string): string {
  const [rawInt = "", rawFrac = ""] = value.trim().split(".")
  const int = rawInt.replace(/^0+(?=\d)/, "") || "0"
  const frac = rawFrac.replace(/0+$/, "")
  return frac ? `${int}.${frac}` : int
}

/**
 * Two different, active units of the SAME type. Returns the pair when valid.
 * (A collection may mix types, a global rule may not: kg to metre has no meaning.)
 */
export function checkConversionUnits(
  fromUnitId: string,
  toUnitId: string,
  found: readonly ConversionUnitRef[]
): RuleResult<{ from: ConversionUnitRef; to: ConversionUnitRef }, Code> {
  if (fromUnitId === toUnitId)
    return reject(Err.UNIT_CONVERSION_SAME_UNIT, "A conversion needs two different units")
  const from = found.find((u) => u.id === fromUnitId)
  const to = found.find((u) => u.id === toUnitId)
  if (!from || !to || !from.isActive || !to.isActive)
    return reject(Err.UNIT_CONVERSION_UNIT_NOT_FOUND, "Unit not found")
  if (from.type !== to.type)
    return reject(Err.UNIT_CONVERSION_TYPE_MISMATCH, "Both units must measure the same thing")
  return pass({ from, to })
}

export function checkFactor(value: string): RuleResult<string, Code> {
  return isValidFactor(value)
    ? pass(normalizeDecimal(value))
    : reject(Err.UNIT_CONVERSION_INVALID_FACTOR, "The factor must be a number greater than zero")
}

export interface StoredRule {
  fromUnitId: string
  toUnitId: string
  factor: string
  isActive: boolean
}

/**
 * Direct lookup only, no chaining. A stored rule (from, to, f) answers (from, to) with f and
 * (to, from) with 1 / f. Inactive rules never answer. Returns null when there is no direct rule.
 * The inverse is computed with BigInt at 12 decimals (the column scale) and trimmed.
 */
export function lookupFactor(
  rules: readonly StoredRule[],
  fromUnitId: string,
  toUnitId: string
): { factor: string; inverse: boolean } | null {
  const direct = rules.find((r) => r.isActive && r.fromUnitId === fromUnitId && r.toUnitId === toUnitId)
  if (direct) return { factor: normalizeDecimal(direct.factor), inverse: false }
  const reverse = rules.find((r) => r.isActive && r.fromUnitId === toUnitId && r.toUnitId === fromUnitId)
  if (reverse) return { factor: invertFactor(reverse.factor), inverse: true }
  return null
}

const SCALE = 12
const toScaled = (value: string): bigint => {
  const [int = "0", frac = ""] = normalizeDecimal(value).split(".")
  return BigInt(int + frac.padEnd(SCALE, "0").slice(0, SCALE))
}

/**
 * 1 / factor, to 12 decimals, rounded half up, as a normalized decimal string.
 *
 * The rounding is half up, not truncation, and that is a decision rather than an accident: a
 * conversion factor that does not divide evenly loses its last place either way, and rounding is the
 * closer answer to the true value. Truncating here is wrong, and 1/6 is the case that shows it:
 * truncating gives 0.166666666666 where this function gives 0.166666666667, so the same conversion
 * resolves to a different factor depending on which path produced it. (1/3 is not that case - its
 * thirteenth digit is 3, so rounding and truncation agree at 12 places.) If a caller needs a shorter
 * scale, round again at that scale rather than dividing again with a different helper.
 */
export function invertFactor(factor: string): string {
  const scaled = toScaled(factor)
  if (scaled <= 0n) throw new Error("factor must be greater than zero")
  const one = 10n ** BigInt(SCALE * 2)
  const q = (one * 2n + scaled) / (scaled * 2n)
  const s = q.toString().padStart(SCALE + 1, "0")
  const int = s.slice(0, s.length - SCALE)
  const frac = s.slice(s.length - SCALE)
  return normalizeDecimal(`${int}.${frac}`)
}

/**
 * `baseQty` expressed in a unit whose factor is `factor` (1 unit = factor base units), truncated to
 * the scale a document stores a quantity at (numeric(18, 6), QUANTITY_SCALE).
 *
 * Truncated, not rounded up, and that is deliberate: every write path multiplies the quantity it is
 * given back by the factor and refuses to exceed what is left (SALES_INVOICE_EXCEEDS_UNINVOICED,
 * VENDOR_BILL_EXCEEDS_UNBILLED). Rounding 2/3 up to 0.666667 multiplies back to 2.000001 base units
 * and the document is refused; truncating keeps the document inside the remainder it came from.
 *
 * The division is one exact BigInt step at 12 decimals and the result is cut once, at the document
 * scale. Going through a rounded reciprocal instead keeps its error: three base units at a factor
 * of 3 came back as 0.999999 that way and come back as 1 here, and a large base quantity loses
 * places the single division keeps (1000000 / 3 is 333333.333333, not 333333).
 */
export function unitQtyFromBase(baseQty: string, factor: string): string {
  const scaledFactor = toScaled(factor)
  if (scaledFactor <= 0n) throw new Error("factor must be greater than zero")
  // One division at 12 decimals, then one cut to the document scale. Dividing through a rounded
  // reciprocal instead keeps its error: 3 / 3 came back as 0.999999 that way.
  const quotient = (toScaled(baseQty) * 10n ** BigInt(SCALE)) / scaledFactor
  const whole = quotient / 10n ** BigInt(SCALE - QUANTITY_SCALE)
  const digits = whole.toString().padStart(QUANTITY_SCALE + 1, "0")
  const int = digits.slice(0, digits.length - QUANTITY_SCALE)
  const frac = digits.slice(digits.length - QUANTITY_SCALE)
  return normalizeDecimal(`${int}.${frac}`)
}

export const unitConversionRules = {
  isValidFactor,
  normalizeDecimal,
  checkConversionUnits,
  checkFactor,
  lookupFactor,
  invertFactor,
  unitQtyFromBase,
} as const

export type UnitConversionRules = typeof unitConversionRules
