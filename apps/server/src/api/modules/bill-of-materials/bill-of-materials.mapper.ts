import type { BomCostLineDto, BomDetailDto, BomDto, BomLineDto, ItemBomSummary } from "@avuny/contracts"
import type { BillOfMaterials, BomCostLine, BomLine } from "@avuny/db"

export interface Names {
  itemNames: Map<string, string>
  unitSymbols: Map<string, string>
  costTypeNames: Map<string, string>
  itemActive?: Map<string, boolean>
  lineCount?: number
}

export const toBomDto = (row: BillOfMaterials, names: Names): BomDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  outputItemId: row.outputItemId,
  outputItemName: names.itemNames.get(row.outputItemId) ?? null,
  outputUnitId: row.outputUnitId,
  outputUnitSymbol: names.unitSymbols.get(row.outputUnitId) ?? null,
  outputQty: row.outputQty,
  outputBaseQty: row.outputBaseQty,
  isDefault: row.isDefault,
  isActive: row.isActive,
  notes: row.notes,
  lineCount: names.lineCount ?? 0,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

export const toBomLineDto = (row: BomLine, names: Names): BomLineDto => ({
  id: row.id,
  bomId: row.bomId,
  lineNo: row.lineNo,
  itemId: row.itemId,
  itemName: names.itemNames.get(row.itemId) ?? null,
  itemIsActive: names.itemActive?.get(row.itemId) ?? true,
  unitId: row.unitId,
  unitSymbol: names.unitSymbols.get(row.unitId) ?? null,
  quantity: row.qty,
  conversionFactorSnapshot: row.conversionFactorSnapshot,
  baseQty: row.baseQty,
  scrapPercent: row.scrapPercent,
  notes: row.notes,
})

export const toBomCostLineDto = (row: BomCostLine, names: Names): BomCostLineDto => ({
  id: row.id,
  bomId: row.bomId,
  lineNo: row.lineNo,
  costTypeId: row.costTypeId,
  costTypeName: names.costTypeNames.get(row.costTypeId) ?? null,
  description: row.description,
  quantity: row.quantity,
  rateMinor: row.rateMinor === null ? null : String(row.rateMinor),
  amountMinor: String(row.amountMinor),
  scalesWithQty: row.scalesWithQty,
})

export const toBomDetailDto = (
  bom: BillOfMaterials,
  lines: BomLine[],
  costLines: BomCostLine[],
  names: Names
): BomDetailDto => ({
  ...toBomDto(bom, { ...names, lineCount: lines.length }),
  lines: lines.map((l) => toBomLineDto(l, names)),
  costLines: costLines.map((l) => toBomCostLineDto(l, names)),
})

export const toItemBomSummary = (row: BillOfMaterials, names: Names): ItemBomSummary => ({
  id: row.id,
  code: row.code,
  name: row.name,
  outputItemId: row.outputItemId,
  outputItemName: names.itemNames.get(row.outputItemId) ?? null,
  outputQty: row.outputQty,
  outputUnitId: row.outputUnitId,
  isDefault: row.isDefault,
  isActive: row.isActive,
  lineCount: names.lineCount ?? 0,
})
