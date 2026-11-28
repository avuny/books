export type ItemUnitPrices = {
  baseUnitId: string
  /** Cost price per base unit. */
  costPrice: string | null
  /** Cost price per 1 of a unit, by unit id (only units that have one). */
  byUnit: Record<string, string>
}

/** Cost price for the chosen unit: its own price, or the item's cost price for the base unit. Null when unknown. */
export function pickUnitPrice(p: ItemUnitPrices | undefined, unitId: string): string | null {
  if (!p || !unitId) return null
  if (p.byUnit[unitId]) return p.byUnit[unitId]
  if (unitId === p.baseUnitId) return p.costPrice
  return null
}

/** True when the price field may be overwritten: empty, zero, or still one of the item's own prices (not typed by the user). */
export function isAutoPrice(p: ItemUnitPrices | undefined, typed: string | undefined): boolean {
  const v = (typed ?? "").trim()
  if (!v || Number(v) === 0) return true
  if (!p) return false
  const known = [p.costPrice, ...Object.values(p.byUnit)].filter((x): x is string => Boolean(x))
  return known.some((k) => Number(k) === Number(v))
}
