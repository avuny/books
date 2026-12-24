import type { ItemUnit, ItemUnitSource } from "@avuny/contracts"

/**
 * Document-line unit options from the #568 item-units lookup (#570).
 *
 * The lookup is the single source of truth for which units a line may name:
 * base first, then collection units for a collection item or globally
 * convertible units for a single-unit item. This helper only shapes that
 * response for a picker — it does no conversion math. Factors and selling
 * price defaults come from the API (a global entry's price is already
 * base price x factor, computed server-side) and stay editable on the line.
 *
 * `viaGlobalRuleLabel` is the localized marker copy (item locale key
 * `form.unitViaGlobalRule`), passed in by the caller that owns `t`.
 */
export type ItemUnitOptions = {
  baseUnitId: string
  options: { value: string; label: string }[]
  factorByUnit: Record<string, string>
  /** Default selling price per unit, only for units the lookup priced. */
  sellingPriceByUnit: Record<string, string>
  sourceByUnit: Record<string, ItemUnitSource>
}

/** "12.500000" -> "12.5", "12.000000" -> "12". */
function trimDecimal(v: string): string {
  return v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v
}

export function buildItemUnitOptions(
  units: ItemUnit[],
  viaGlobalRuleLabel: string
): ItemUnitOptions {
  const factorByUnit: Record<string, string> = {}
  const sellingPriceByUnit: Record<string, string> = {}
  const sourceByUnit: Record<string, ItemUnitSource> = {}
  const options = units.map((u) => {
    factorByUnit[u.unitId] = trimDecimal(u.factor)
    sourceByUnit[u.unitId] = u.source
    if (u.sellingPrice)
      sellingPriceByUnit[u.unitId] = trimDecimal(u.sellingPrice)
    const label =
      u.source === "global" && viaGlobalRuleLabel
        ? `${u.name} (${u.symbol}) — ${viaGlobalRuleLabel}`
        : `${u.name} (${u.symbol})`
    return { value: u.unitId, label }
  })
  return {
    baseUnitId: units.find((u) => u.isBase)?.unitId ?? units[0]?.unitId ?? "",
    options,
    factorByUnit,
    sellingPriceByUnit,
    sourceByUnit,
  }
}
