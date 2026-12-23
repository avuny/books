import type { ItemUnit } from "@avuny/contracts/item"

import { invertFactor, normalizeDecimal } from "../unit-conversion/unit-conversion.rules.js"

/** A unit row as the repository returns it: enough for the entry's label. */
export type UnitLabel = { id: string; name: string; symbol: string }

/** One unit of the item's collection, with how many base units one of it equals. */
export type CollectionUnitFactor = { unit: UnitLabel; factor: string; sellingPrice?: string | null }

/**
 * Base price x factor, exact decimal arithmetic, normalized ("10" x "0.001" -> "0.01").
 * The factor is the one the entry itself carries, so the price a line defaults to always
 * matches the factor it snapshots. Null when there is no base price to scale.
 */
function priceDefault(baseSellingPrice: string | null, factor: string): string | null {
  if (baseSellingPrice == null) return null
  const price = baseSellingPrice.trim()
  if (!/^\d+(\.\d+)?$/.test(price) || !/^\d+(\.\d+)?$/.test(factor)) return null
  const [pw = "0", pf = ""] = price.split(".")
  const [fw = "0", ff = ""] = factor.split(".")
  const product = (BigInt(pw + pf) * BigInt(fw + ff)).toString()
  const scale = pf.length + ff.length
  if (scale === 0) return normalizeDecimal(product)
  const padded = product.padStart(scale + 1, "0")
  return normalizeDecimal(`${padded.slice(0, padded.length - scale)}.${padded.slice(padded.length - scale)}`)
}

/** One active global conversion with both unit labels resolved. Reads "1 fromUnit = factor toUnit" (#565). */
export type GlobalConversion = {
  fromUnitId: string
  toUnitId: string
  factor: string
  fromUnit: UnitLabel
  toUnit: UnitLabel
}

/**
 * The units a document line may name for an item (#568, U2).
 *
 * A collection item offers its base unit plus the other units of its collection, and a global
 * rule never overrides a collection factor. A single-unit item offers its base unit plus every
 * unit an active global conversion connects to it, in both directions, each entry carrying the
 * pair its factor came from so a line can snapshot the provenance and not just the number.
 * A global entry's price default is base price x factor, returned by the lookup (#568);
 * base and collection entries carry their stored price, or null when none is set.
 */
export function buildItemUnits(input: {
  baseUnit: UnitLabel
  /** The item's selling price per base unit (the #995 base-price rule, resolved by the caller). */
  baseSellingPrice: string | null
  /** The item's mode. A single-unit item still carries a hidden one-unit collection, so the mode decides. */
  unitMode: "single" | "collection"
  collectionUnits: CollectionUnitFactor[] | null
  globalConversions: GlobalConversion[]
}): ItemUnit[] {
  const base: ItemUnit = {
    unitId: input.baseUnit.id,
    name: input.baseUnit.name,
    symbol: input.baseUnit.symbol,
    factor: "1",
    isBase: true,
    source: "base",
    derivedFrom: null,
    inverse: false,
    sellingPrice: input.baseSellingPrice,
  }

  if (input.unitMode === "collection" && input.collectionUnits && input.collectionUnits.length > 0) {
    const seen = new Set<string>([base.unitId])
    const entries: ItemUnit[] = [base]
    for (const row of input.collectionUnits) {
      if (seen.has(row.unit.id)) continue
      seen.add(row.unit.id)
      entries.push({
        unitId: row.unit.id,
        name: row.unit.name,
        symbol: row.unit.symbol,
        // Stored factors come back at the column's scale ("12.000000000000"); the lookup
        // answers with the canonical decimal, same as the inverted global factor.
        factor: normalizeDecimal(row.factor),
        isBase: false,
        source: "collection",
        derivedFrom: null,
        inverse: false,
        sellingPrice: row.sellingPrice ?? null,
      })
    }
    return entries
  }

  // Single-unit item: only direct rules, no chaining (#565). A unit reachable both ways keeps the
  // rule that runs from the base unit, because that is the factor the document multiplies by.
  const byUnit = new Map<string, ItemUnit>()
  for (const rule of input.globalConversions) {
    if (rule.fromUnitId === rule.toUnitId) continue
    if (rule.fromUnitId === input.baseUnit.id) {
      if (rule.toUnitId === input.baseUnit.id) continue
      // The rule reads "1 base = factor of this unit", so one of this unit is 1/factor base units.
      // invertFactor is the conversion module's reciprocal: 12 decimals, rounded half up. The loop
      // keeps its own branch because it is enumerating the units a rule connects to the base unit,
      // not answering one lookup; only the arithmetic has one implementation.
      const factor = invertFactor(rule.factor)
      byUnit.set(rule.toUnitId, {
        unitId: rule.toUnitId,
        name: rule.toUnit.name,
        symbol: rule.toUnit.symbol,
        factor,
        isBase: false,
        source: "global",
        derivedFrom: { fromUnitId: rule.fromUnitId, toUnitId: rule.toUnitId },
        inverse: true,
        sellingPrice: priceDefault(input.baseSellingPrice, factor),
      })
    } else if (rule.toUnitId === input.baseUnit.id) {
      if (byUnit.has(rule.fromUnitId)) continue
      const factor = normalizeDecimal(rule.factor)
      byUnit.set(rule.fromUnitId, {
        unitId: rule.fromUnitId,
        name: rule.fromUnit.name,
        symbol: rule.fromUnit.symbol,
        factor,
        isBase: false,
        source: "global",
        derivedFrom: { fromUnitId: rule.fromUnitId, toUnitId: rule.toUnitId },
        inverse: false,
        sellingPrice: priceDefault(input.baseSellingPrice, factor),
      })
    }
  }
  return [base, ...byUnit.values()]
}
