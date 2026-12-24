export type ItemUnitPrices = {
  baseUnitId: string
  /** Cost price per base unit. */
  costPrice: string | null
  /** Cost price per 1 of a unit, by unit id (only units that have one). */
  byUnit: Record<string, string>
  /** Base units per 1 of a unit, by unit id (#570 global units). */
  factorByUnit?: Record<string, string>
}

/** Exact decimal multiplication for cost x factor, no float rounding (10 x 12 = 120, 0.1 x 3 = 0.3). */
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
 * Cost price for the chosen unit: its own price, the item's cost price for the base unit, else
 * base cost x the unit's factor — a global unit carries no stored cost, so its default is the
 * base cost scaled (#570), editable on the line. Null when unknown.
 */
export function pickUnitPrice(
  p: ItemUnitPrices | undefined,
  unitId: string
): string | null {
  if (!p || !unitId) return null
  if (p.byUnit[unitId]) return p.byUnit[unitId]
  if (unitId === p.baseUnitId) return p.costPrice
  const factor = p.factorByUnit?.[unitId]
  if (!p.costPrice || !factor) return null
  return multiplyDecimal(p.costPrice, factor)
}

/** True when the price field may be overwritten: empty, zero, or still one of the item's own prices (not typed by the user). */
export function isAutoPrice(
  p: ItemUnitPrices | undefined,
  typed: string | undefined
): boolean {
  const v = (typed ?? "").trim()
  if (!v || Number(v) === 0) return true
  if (!p) return false
  const derived = Object.keys(p.factorByUnit ?? {})
    .map((unitId) => pickUnitPrice(p, unitId))
    .filter((x): x is string => Boolean(x))
  const known = [p.costPrice, ...Object.values(p.byUnit), ...derived].filter(
    (x): x is string => Boolean(x)
  )
  return known.some((k) => Number(k) === Number(v))
}
