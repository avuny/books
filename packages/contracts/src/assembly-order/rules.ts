/**
 * PURE assembly order rules. No I/O: the service loads rows, these decide.
 * Decimal strings only, BigInt arithmetic, never floats.
 */
import { ASSEMBLY_MAX_OUTPUTS } from "./constants.js"

/** Reused from the BOM module (same rule, same rounding): amount = quantity x rate, half up. */
export { expectedCostLineAmountMinor as expectedAssemblyCostLineAmountMinor } from "../bill-of-materials/rules.js"

const SCALE = 1_000_000n

/** "12.345" -> 12345000n (six decimals). Invalid input throws: callers validate first. */
export function toScaled6(value: string): bigint {
  const [int = "0", frac = ""] = value.trim().split(".")
  return BigInt(`${int || "0"}${frac.padEnd(6, "0").slice(0, 6)}`)
}

/** 12345000n -> "12.345". Always six decimals, trailing zeros trimmed. */
export function fromScaled6(value: bigint): string {
  const negative = value < 0n
  const abs = negative ? -value : value
  const int = abs / SCALE
  const frac = (abs % SCALE).toString().padStart(6, "0").replace(/0+$/, "")
  return `${negative ? "-" : ""}${int}${frac ? `.${frac}` : ""}`
}

/** Half-up division of two positive BigInts (SPEC R9, R10 rounding). */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error("denominator must be positive")
  const quotient = numerator / denominator
  const remainder = numerator % denominator
  return remainder * 2n >= denominator ? quotient + 1n : quotient
}

/**
 * SPEC R9: component base qty = BOM line base qty x scale factor x (1 + scrap % / 100),
 * rounded half up to 6 decimals. Exact rational math, no intermediate rounding of the factor.
 * All inputs are decimal strings in base units except `scrapPercent` ("0".."100", 2 decimals).
 */
export function scaleComponentBaseQty(input: {
  bomLineBaseQty: string
  orderOutputBaseQty: string
  bomOutputBaseQty: string
  scrapPercent: string
}): string {
  const lineBase = toScaled6(input.bomLineBaseQty)
  const orderBase = toScaled6(input.orderOutputBaseQty)
  const bomBase = toScaled6(input.bomOutputBaseQty)
  if (bomBase <= 0n) throw new Error("bom output base quantity must be positive")
  const scrapBasisPoints = toScaled6(input.scrapPercent) / 10_000n // percent -> 1/10000 of 100
  const numerator = lineBase * orderBase * (10_000n + scrapBasisPoints)
  const denominator = bomBase * 10_000n
  return fromScaled6(roundHalfUpDiv(numerator, denominator))
}

/**
 * SPEC R10: a cost line with `scales_with_qty` is multiplied by the same factor and rounded
 * half up to whole minor units. Returns a minor-unit string.
 */
export function scaleCostLineAmountMinor(input: {
  amountMinor: string
  orderOutputBaseQty: string
  bomOutputBaseQty: string
}): string {
  const amount = BigInt(input.amountMinor.trim())
  const orderBase = toScaled6(input.orderOutputBaseQty)
  const bomBase = toScaled6(input.bomOutputBaseQty)
  if (bomBase <= 0n) throw new Error("bom output base quantity must be positive")
  return roundHalfUpDiv(amount * orderBase, bomBase).toString()
}

/** SPEC R4: v1 has exactly one output row. */
export function isSingleOutput(outputCount: number): boolean {
  return outputCount === ASSEMBLY_MAX_OUTPUTS
}

/** SPEC R24: the assembly date may not be in the future. Both are ISO dates (YYYY-MM-DD). */
export function isAssemblyDateInFuture(assemblyDate: string, today: string): boolean {
  return assemblyDate > today
}

/** ISO date (YYYY-MM-DD) plus whole months, clamping the day to the target month's last day. */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number]
  const zeroBased = m - 1 + months
  const year = y + Math.floor(zeroBased / 12)
  const month = ((zeroBased % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const day = Math.min(d, lastDay)
  return `${year.toString().padStart(4, "0")}-${(month + 1).toString().padStart(2, "0")}-${day
    .toString()
    .padStart(2, "0")}`
}

/** Earliest non-null ISO date, or null when every value is null. */
export function earliestDate(dates: readonly (string | null | undefined)[]): string | null {
  let earliest: string | null = null
  for (const value of dates) {
    if (!value) continue
    if (earliest === null || value < earliest) earliest = value
  }
  return earliest
}

/**
 * SPEC R14 (Q6): the output expiry cap is the earliest expiry among the consumed
 * expiry-tracked component batches. The item's shelf life gives the starting date.
 */
export function outputExpiryCap(input: {
  manufacturedOn: string
  shelfLifeMonths: number | null
  componentExpiries: readonly (string | null | undefined)[]
}): string | null {
  const shelfLife =
    input.shelfLifeMonths === null ? null : addMonths(input.manufacturedOn, input.shelfLifeMonths)
  const component = earliestDate(input.componentExpiries)
  if (shelfLife === null) return component
  if (component === null) return shelfLife
  return component < shelfLife ? component : shelfLife
}

/** SPEC R14: the user may shorten the expiry, never lengthen it past the cap. */
export function isOutputExpiryAllowed(entered: string, cap: string | null): boolean {
  return cap === null || entered <= cap
}
