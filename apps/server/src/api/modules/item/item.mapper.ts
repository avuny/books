import { baseUnitSellingPrice } from "@avuny/contracts"
import type { ItemDto, ItemListItemDto, ItemSaleOption, UnitDto } from "@avuny/contracts"
import type { Unit } from "@avuny/db"
import type { ItemRow, SaleOptionRow } from "./item.repository.js"
import { buildItemUnits } from "./item-units.rules.js"

const toUnit = (unit: Unit): UnitDto => ({
  id: unit.id,
  orgId: unit.orgId ?? null,
  name: unit.name,
  nameAr: unit.nameAr ?? null,
  nameTranslations: unit.nameTranslations ?? {},
  symbol: unit.symbol,
  type: unit.type,
  isActive: unit.isActive,
  isSystem: unit.orgId === null,
  createdAt: unit.createdAt.toISOString(),
  updatedAt: unit.updatedAt.toISOString(),
})

export function toItemDto(row: ItemRow): ItemDto {
  const { item, settings, expirySettings } = row
  return {
    id: item.id,
    orgId: item.orgId,
    name: item.name,
    description: item.description,
    sku: item.sku,
    barcode: item.barcode,
    categoryId: item.categoryId,
    categoryName: row.categoryName,
    taxClassId: item.taxClassId ?? null,
    // #1839: the class behind taxClassId, so the detail page can show the classification. The read is
    // a left join, so an item with no class comes back as a row of nulls; that is "not set", not a class.
    taxClass: row.taxClass?.id
      ? {
          id: row.taxClass.id,
          code: row.taxClass.code ?? "",
          nameEn: row.taxClass.nameEn ?? "",
          nameAr: row.taxClass.nameAr ?? "",
        }
      : null,
    baseUnit: toUnit(row.unit),
    unitCollectionId: item.unitCollectionId,
    unitMode: item.unitMode,
    canAssembled: item.canAssembled,
    isReturnable: item.isReturnable,
    isInventoryTracked: item.isInventoryTracked,
    isBatchTracked: item.isBatchTracked,
    isExpiryTracked: item.isExpiryTracked,
    expirySettings: expirySettings
      ? {
          defaultShelfLifeValue: expirySettings.defaultShelfLifeValue,
          defaultShelfLifeUnit: expirySettings.defaultShelfLifeUnit,
        }
      : null,
    inventoryValuationMethod: item.inventoryValuationMethod,
    isActive: item.isActive,
    allowNegativeStock: settings?.allowNegativeStock ?? false,
    reorderPoint: settings?.reorderPoint ?? null,
    costPrice: item.costPrice ?? null,
    sellingPrice: item.sellingPrice ?? null,
    unitPrices: (row.unitPrices ?? []).map(({ price, unit }) => ({
      unit: toUnit(unit),
      costPrice: price.costPrice ?? null,
      sellingPrice: price.sellingPrice ?? null,
    })),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }
}

/**
 * #992: below the item's own reorder point, decided here so every surface reads one answer.
 *
 * The rule is the dashboard's (#991/#1100): only an active, inventory tracked item with a reorder
 * point can be below it, and "below" is strict. On hand is the row's on-hand for the scope the list
 * was asked for; an item with no stock row reads zero on hand, the way the list already shows it.
 */
function isBelowReorderPoint(row: ItemRow): boolean {
  const { item, settings } = row
  const reorderPoint = settings?.reorderPoint
  if (!item.isActive || !item.isInventoryTracked) return false
  if (reorderPoint === null || reorderPoint === undefined) return false
  const onHand = row.onHandQuantity ?? "0"
  return Number(onHand) < Number(reorderPoint)
}

export function toItemListItemDto(row: ItemRow): ItemListItemDto {
  const { item } = row
  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    barcode: item.barcode,
    categoryId: item.categoryId,
    categoryName: row.categoryName,
    baseUnit: toUnit(row.unit),
    isInventoryTracked: item.isInventoryTracked,
    isBatchTracked: item.isBatchTracked,
    isExpiryTracked: item.isExpiryTracked,
    isActive: item.isActive,
    availableQuantity: row.availableQuantity ?? (item.isInventoryTracked ? "0" : null),
    reorderPoint: row.settings?.reorderPoint ?? null,
    isBelowReorderPoint: isBelowReorderPoint(row),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  }
}

/** "1000.000000000000" -> "1000", "0.500000" -> "0.5". */
const trimDecimal = (v: string): string =>
  v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v

export function toItemSaleOption(row: SaleOptionRow): ItemSaleOption {
  const { item, unit } = row
  // Base-unit prices normally live on items.selling_price. A base row can still exist in
  // item_unit_prices (bug #995); it is only the fallback: when both carry a price the item
  // column wins, and that is the price the till charges (baseUnitSellingPrice).
  const storedBasePrice = row.units.find((u) => u.unit.id === unit.id)?.sellingPrice ?? null
  const basePrice = baseUnitSellingPrice(item.sellingPrice, storedBasePrice === null ? null : trimDecimal(storedBasePrice))
  const others = row.units
    .filter((u) => u.unit.id !== unit.id)
    .map((u) => ({
      unitId: u.unit.id,
      name: u.unit.name,
      symbol: u.unit.symbol,
      factor: trimDecimal(u.factor),
      isBase: false,
      source: "collection" as const,
      sellingPrice: u.sellingPrice === null ? null : trimDecimal(u.sellingPrice),
    }))
  // A single-unit item also sells in its globally convertible units (#570): the same #568
  // rule the document lines read, so factor, direction and the base x factor price default
  // have one implementation. A collection item offers its collection units only.
  const globals = item.unitMode === "collection"
    ? []
    : buildItemUnits({
        baseUnit: unit,
        baseSellingPrice: basePrice,
        unitMode: "single",
        collectionUnits: null,
        globalConversions: row.globalConversions,
      })
        .filter((u) => u.source === "global")
        .map((u) => ({
          unitId: u.unitId,
          name: u.name,
          symbol: u.symbol,
          factor: u.factor,
          isBase: false,
          source: "global" as const,
          sellingPrice: u.sellingPrice,
        }))
  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    barcode: item.barcode,
    sellingPrice: basePrice,
    baseUnit: toUnit(unit),
    stockOnHand: row.stockOnHand,
    isInventoryTracked: item.isInventoryTracked,
    units: [
      { unitId: unit.id, name: unit.name, symbol: unit.symbol, factor: "1", isBase: true, source: "base" as const, sellingPrice: item.sellingPrice === null ? basePrice : null },
      ...others,
      ...globals,
    ],
  }
}
