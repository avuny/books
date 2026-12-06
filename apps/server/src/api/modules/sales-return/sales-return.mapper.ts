import type { SalesReturnDto, SalesReturnLineDto } from "@avuny/contracts"
import type { SalesReturnDetailRow, SalesReturnLineDetailRow } from "./sales-return.types.js"

/**
 * `includeCost` is the caller's `read:inventory-costing` (SPEC R38, AC17). When it is false the cost
 * fields are left out of the DTO entirely rather than zeroed, so a caller cannot mistake a hidden
 * cost for a real zero.
 */
export const toSalesReturnLineDto = (l: SalesReturnLineDetailRow, includeCost: boolean): SalesReturnLineDto => ({
  id: l.id,
  salesReturnId: l.salesReturnId,
  lineNo: l.lineNo,
  salesDeliveryLineId: l.salesDeliveryLineId,
  itemId: l.itemId,
  itemName: l.itemName ?? null,
  unitId: l.unitId,
  unitSymbol: l.unitSymbol ?? null,
  baseUnitFactor: l.baseUnitFactorSnapshot,
  quantity: l.quantity,
  baseQuantity: l.baseQuantity,
  batchId: l.batchId ?? null,
  batchNumber: l.batchNumber ?? null,
  // The outbound allocation this line gives back (Q8). Null on a return written before allocation tracking.
  stockMovementLineId: l.stockMovementLineId ?? null,
  condition: l.condition,
  reasonCode: l.reasonCode,
  reasonText: l.reasonText ?? null,
  warehouseId: l.warehouseId ?? null,
  locationId: l.locationId ?? null,
  locationName: l.locationName ?? null,
  ...(includeCost ? { costAmount: String(l.costAmount) } : {}),
})

export const toSalesReturnDto = (
  r: SalesReturnDetailRow,
  lines: SalesReturnLineDetailRow[],
  includeCost: boolean
): SalesReturnDto => ({
  id: r.id,
  number: r.number,
  salesDeliveryId: r.salesDeliveryId,
  salesDeliveryNumber: r.salesDeliveryNumber ?? null,
  partyId: r.partyId,
  customerName: r.customerNameSnapshot ?? null,
  returnDate: r.returnDate,
  notes: r.notes ?? null,
  status: r.status,
  currency: r.currency,
  ...(includeCost ? { totalCost: String(r.totalCostAmount) } : {}),
  stockMovementId: r.stockMovementId ?? null,
  journalEntryId: r.journalEntryId ?? null,
  writeOffJournalEntryId: r.writeOffJournalEntryId ?? null,
  postedAt: r.postedAt?.toISOString() ?? null,
  postedBy: r.postedBy ?? null,
  reversedAt: r.reversedAt?.toISOString() ?? null,
  reversedBy: r.reversedBy ?? null,
  reverseReason: r.reverseReason ?? null,
  createdBy: r.createdBy ?? null,
  lines: lines.map((l) => toSalesReturnLineDto(l, includeCost)),
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})
