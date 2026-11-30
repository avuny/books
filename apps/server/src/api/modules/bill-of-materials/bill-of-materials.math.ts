/**
 * PURE decimal math of the BOM service. Decimal strings only, BigInt arithmetic, never floats.
 * Quantities are scale 6 (numeric(18,6)); unit costs from cost pools are scale up to 10 minor units
 * per base unit. Mirrors item-unit.rules.ts style.
 */

const SCALE = 6

type Parsed = { n: bigint; scale: number }

export function parseDec(value: string): Parsed {
  const t = value.trim().replace(/^\+/, "")
  const [int = "0", frac = ""] = t.split(".")
  return { n: BigInt(`${int || "0"}${frac}`), scale: frac.length }
}

/** n / 10^drop, rounded half up (n >= 0). */
export function roundDrop(n: bigint, drop: number): bigint {
  if (drop <= 0) return n * 10n ** BigInt(-drop)
  const div = 10n ** BigInt(drop)
  const q = n / div
  return (n % div) * 2n >= div ? q + 1n : q
}

export function formatDec(n: bigint, scale: number): string {
  const digits = n.toString().padStart(scale + 1, "0")
  if (scale === 0) return digits
  const body = `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
  return body.replace(/0+$/, "").replace(/\.$/, "")
}

/** a * b at scale 6, rounded half up. */
export function mulQty(a: string, b: string): string {
  const x = parseDec(a)
  const y = parseDec(b)
  return formatDec(roundDrop(x.n * y.n, x.scale + y.scale - SCALE), SCALE)
}

/** a / b at scale 6, rounded half up. Throws on division by zero. */
export function divQty(a: string, b: string): string {
  const x = parseDec(a)
  const y = parseDec(b)
  if (y.n === 0n) throw new Error("Division by zero")
  const num = x.n * 10n ** BigInt(y.scale + SCALE)
  const den = y.n * 10n ** BigInt(x.scale)
  const q = num / den
  return formatDec((num % den) * 2n >= den ? q + 1n : q, SCALE)
}

/** Base qty with scrap applied: base * (1 + scrap/100) at scale 6, half up (R7). */
export function withScrap(baseQty: string, scrapPercent: string): string {
  const s = parseDec(scrapPercent)
  const factor = formatDec(100n * 10n ** BigInt(s.scale) + s.n, s.scale + 2)
  return mulQty(baseQty, factor)
}

/** floor(a / b) for non-negative decimal strings, integer string. b = 0 yields "0". */
export function floorDivQty(a: string, b: string): string {
  const x = parseDec(a)
  const y = parseDec(b)
  if (y.n === 0n) return "0"
  const num = x.n * 10n ** BigInt(y.scale)
  const den = y.n * 10n ** BigInt(x.scale)
  return (num / den).toString()
}

/** consumed base qty x unit cost minor per base unit, rounded half up to whole minor units. */
export function lineValueMinor(baseQty: string, unitCostMinor: string): bigint {
  const q = parseDec(baseQty)
  const c = parseDec(unitCostMinor)
  return roundDrop(q.n * c.n, q.scale + c.scale)
}

/** Major-unit price -> minor-unit price at scale 10, at the currency exponent, half up. */
export function priceToMinor(majorPrice: string, exponent: number): string {
  const p = parseDec(majorPrice)
  return formatDec(roundDrop(p.n * 10n ** BigInt(exponent + 10), p.scale), 10)
}

/** Minor-unit price (scale 10) -> major-unit string for display (6 decimals, half up). */
export function minorToMajor(minorPrice: string, exponent: number): string {
  const p = parseDec(minorPrice)
  const num = p.n * 10n ** BigInt(SCALE)
  const den = 10n ** BigInt(p.scale + exponent)
  const q = num / den
  return formatDec((num % den) * 2n >= den ? q + 1n : q, SCALE)
}

/** amount x ratio (decimal), whole minor units, half up. */
export function scaleMinor(amountMinor: number, ratio: string): bigint {
  const r = parseDec(ratio)
  return roundDrop(BigInt(amountMinor) * r.n, r.scale)
}

/** amount / qty (decimal), whole minor units, half up. qty = 0 yields 0n. */
export function divMinorByQty(amountMinor: bigint, qty: string): bigint {
  const r = parseDec(qty)
  if (r.n === 0n) return 0n
  const num = amountMinor * 10n ** BigInt(r.scale)
  const q = num / r.n
  return (num % r.n) * 2n >= r.n ? q + 1n : q
}
