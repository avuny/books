/**
 * The unit price a picked item should fill into a sales order line.
 *
 * `null` means leave the line alone: the user already typed a price and it is theirs to keep.
 * A string is what to write - the item's selling price, or "" when the item has none, because a
 * blank field asks the cashier for a price while a zero looks like one that was already decided.
 *
 * Cost is deliberately not a fallback. A sale priced at the item's cost undercharges on every
 * line, silently, until someone notices and retypes it (#1547).
 */
export function defaultUnitPrice(
  sellingPrice: string | null,
  typed: string
): string | null {
  const typedIsEmptyOrZero = typed.trim() === "" || Number(typed) === 0
  if (!typedIsEmptyOrZero) return null
  return sellingPrice ?? ""
}

/** Selling prices an item carries into a line, per unit. */
export type ItemUnitSellingPrices = {
  baseUnitId: string
  /** Selling price per base unit. */
  sellingPrice: string | null
  /** Selling price per 1 of a unit, by unit id (only units that have one). */
  byUnit: Record<string, string>
  /** Base units per 1 of a unit, by unit id (base unit itself is 1). */
  factorByUnit: Record<string, string>
}

/** Exact decimal multiplication for price x factor, no float rounding (150 x 12 = 1800, 0.1 x 3 = 0.3). */
function multiplyDecimal(a: string, b: string): string | null {
  const parse = (s: string) => {
    const m = /^(\d+)(?:\.(\d+))?$/.exec(s.trim())
    if (!m) return null
    const frac = m[2] ?? ""
    return { n: BigInt(m[1] + frac), scale: frac.length }
  }
  const pa = parse(a)
  const pb = parse(b)
  if (!pa || !pb) return null
  const scale = pa.scale + pb.scale
  const digits = (pa.n * pb.n).toString().padStart(scale + 1, "0")
  const body =
    scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
  return body.includes(".") ? body.replace(/0+$/, "").replace(/\.$/, "") : body
}

/**
 * Selling price for the chosen unit (#1612): the unit's own configured selling price when it has
 * one, else the base selling price x the unit's conversion factor. Null when neither is known, so
 * the caller leaves the field for the user instead of inventing a price.
 */
export function pickUnitSellingPrice(
  p: ItemUnitSellingPrices | undefined,
  unitId: string
): string | null {
  if (!p || !unitId) return null
  if (p.byUnit[unitId]) return p.byUnit[unitId]
  if (!p.sellingPrice) return null
  if (unitId === p.baseUnitId) return p.sellingPrice
  const factor = p.factorByUnit[unitId]
  if (!factor) return null
  return multiplyDecimal(p.sellingPrice, factor)
}

/**
 * True when the price field may be re-derived on a unit change: empty, zero, or still one of the
 * item's own/derived unit prices. A price the user typed that matches none of those is theirs and
 * survives the unit change.
 */
export function isAutoSellingPrice(
  p: ItemUnitSellingPrices | undefined,
  typed: string | undefined
): boolean {
  const v = (typed ?? "").trim()
  if (!v || Number(v) === 0) return true
  if (!p) return false
  const unitIds = new Set([
    p.baseUnitId,
    ...Object.keys(p.byUnit),
    ...Object.keys(p.factorByUnit),
  ])
  for (const unitId of unitIds) {
    const known = pickUnitSellingPrice(p, unitId)
    if (known !== null && Number(known) === Number(v)) return true
  }
  return false
}
