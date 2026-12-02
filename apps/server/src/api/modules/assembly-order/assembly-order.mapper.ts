import type {
  AssemblyOrderComponentDto,
  AssemblyOrderConsumptionDto,
  AssemblyOrderCostLineDto,
  AssemblyOrderDetailDto,
  AssemblyOrderDto,
  AssemblyOrderListRow,
  AssemblyOrderOutputDto,
} from "@avuny/contracts"
import type {
  AssemblyOrder,
  AssemblyOrderComponent,
  AssemblyOrderConsumption,
  AssemblyOrderCostLine,
  AssemblyOrderOutput,
} from "@avuny/db"

/** Name lookups resolved in one batch per request (SPEC section 6: DTOs carry display names). */
export interface Names {
  itemNames: Map<string, string>
  unitSymbols: Map<string, string>
  locationNames: Map<string, string>
  warehouseNames: Map<string, string>
  costTypeNames: Map<string, string>
  batchNumbers: Map<string, string>
  bomCodes: Map<string, string>
}

export const emptyNames = (): Names => ({
  itemNames: new Map(),
  unitSymbols: new Map(),
  locationNames: new Map(),
  warehouseNames: new Map(),
  costTypeNames: new Map(),
  batchNumbers: new Map(),
  bomCodes: new Map(),
})

const minor = (value: number | null): string | null => (value === null ? null : String(value))
const iso = (value: Date | null): string | null => (value === null ? null : value.toISOString())

export const toAssemblyOrderDto = (row: AssemblyOrder, names: Names): AssemblyOrderDto => ({
  id: row.id,
  number: row.number,
  status: row.status,
  mode: row.mode as AssemblyOrderDto["mode"],
  warehouseId: row.warehouseId,
  warehouseName: names.warehouseNames.get(row.warehouseId) ?? null,
  assemblyDate: row.assemblyDate,
  bomId: row.bomId,
  bomCode: row.bomId ? (names.bomCodes.get(row.bomId) ?? null) : null,
  notes: row.notes,
  currency: row.currency,
  materialCostMinor: minor(row.materialCostMinor),
  additionalCostMinor: minor(row.additionalCostMinor),
  totalCostMinor: minor(row.totalCostMinor),
  consumeMovementId: row.consumeMovementId,
  produceMovementId: row.produceMovementId,
  journalEntryId: row.journalEntryId,
  postedAt: iso(row.postedAt),
  reversedAt: iso(row.reversedAt),
  cancelledAt: iso(row.cancelledAt),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
})

/** SPEC section 7: the list shows the output item and quantity from the order's single output row. */
export const toAssemblyOrderListRowDto = (
  row: AssemblyOrder,
  summary: { itemId: string; qty: string; unitId: string } | undefined,
  names: Names
): AssemblyOrderListRow => ({
  ...toAssemblyOrderDto(row, names),
  outputItemId: summary?.itemId ?? null,
  outputItemName: summary ? (names.itemNames.get(summary.itemId) ?? null) : null,
  outputQty: summary?.qty ?? null,
  outputUnitId: summary?.unitId ?? null,
})

export const toAssemblyComponentDto = (row: AssemblyOrderComponent, names: Names): AssemblyOrderComponentDto => ({
  id: row.id,
  lineNo: row.lineNo,
  itemId: row.itemId,
  itemName: names.itemNames.get(row.itemId) ?? null,
  fromLocationId: row.fromLocationId,
  fromLocationName: names.locationNames.get(row.fromLocationId) ?? null,
  unitId: row.unitId,
  unitSymbol: names.unitSymbols.get(row.unitId) ?? null,
  quantity: row.qty,
  baseQty: row.baseQty,
  plannedBaseQty: row.plannedBaseQty,
  batchId: row.batchId,
  batchNumber: row.batchId ? (names.batchNumbers.get(row.batchId) ?? null) : null,
  bomLineId: row.bomLineId,
  notes: row.notes,
})

export const toAssemblyOutputDto = (row: AssemblyOrderOutput, names: Names): AssemblyOrderOutputDto => ({
  id: row.id,
  lineNo: row.lineNo,
  itemId: row.itemId,
  itemName: names.itemNames.get(row.itemId) ?? null,
  toLocationId: row.toLocationId,
  toLocationName: names.locationNames.get(row.toLocationId) ?? null,
  unitId: row.unitId,
  unitSymbol: names.unitSymbols.get(row.unitId) ?? null,
  quantity: row.qty,
  baseQty: row.baseQty,
  batchNumber: row.batchNumber,
  expiresOn: row.expiresOn,
  resultBatchId: row.resultBatchId,
  resultValueMinor: minor(row.resultValueMinor),
})

export const toAssemblyCostLineDto = (row: AssemblyOrderCostLine, names: Names): AssemblyOrderCostLineDto => ({
  id: row.id,
  lineNo: row.lineNo,
  costTypeId: row.costTypeId,
  costTypeName: names.costTypeNames.get(row.costTypeId) ?? null,
  description: row.description,
  quantity: row.quantity,
  rateMinor: minor(row.rateMinor),
  amountMinor: String(row.amountMinor),
  scalesWithQty: row.scalesWithQty,
})

export const toAssemblyConsumptionDto = (row: AssemblyOrderConsumption, names: Names): AssemblyOrderConsumptionDto => ({
  id: row.id,
  componentId: row.componentId,
  itemId: row.itemId,
  itemName: names.itemNames.get(row.itemId) ?? null,
  fromLocationId: row.fromLocationId,
  batchId: row.batchId,
  batchNumber: row.batchId ? (names.batchNumbers.get(row.batchId) ?? null) : null,
  baseQty: row.baseQty,
  valueMinor: row.valueMinor === null ? "0" : String(row.valueMinor),
})

export const toAssemblyOrderDetailDto = (
  order: AssemblyOrder,
  parts: {
    components: AssemblyOrderComponent[]
    outputs: AssemblyOrderOutput[]
    costLines: AssemblyOrderCostLine[]
    consumptions: AssemblyOrderConsumption[]
  },
  names: Names
): AssemblyOrderDetailDto => ({
  ...toAssemblyOrderDto(order, names),
  components: parts.components.map((row) => toAssemblyComponentDto(row, names)),
  outputs: parts.outputs.map((row) => toAssemblyOutputDto(row, names)),
  costLines: parts.costLines.map((row) => toAssemblyCostLineDto(row, names)),
  consumptions: parts.consumptions.map((row) => toAssemblyConsumptionDto(row, names)),
})
