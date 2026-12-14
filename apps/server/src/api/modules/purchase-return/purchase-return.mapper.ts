import type { PurchaseReturnDto, PurchaseReturnLineDto } from "@avuny/contracts"
import type { PurchaseReturnDetailRow, PurchaseReturnLineDetailRow } from "./purchase-return.types.js"

const toLineDto = (l: PurchaseReturnLineDetailRow): PurchaseReturnLineDto => ({
  id: l.id,
  purchaseReturnId: l.purchaseReturnId,
  lineNo: l.lineNo,
  purchaseReceiptLineId: l.purchaseReceiptLineId,
  itemId: l.itemId,
  itemName: l.itemName ?? null,
  locationId: l.locationId,
  locationName: l.locationName ?? null,
  unitId: l.unitId,
  unitSymbol: l.unitSymbol ?? null,
  baseUnitFactor: l.baseUnitFactorSnapshot,
  quantity: l.quantity,
  baseQuantity: l.baseQuantity,
  batchId: l.batchId ?? null,
  against: l.against,
  engineCostAmount: String(l.engineCostAmount),
})

export const toPurchaseReturnDto = (
  r: PurchaseReturnDetailRow,
  lines: readonly PurchaseReturnLineDetailRow[]
): PurchaseReturnDto => ({
  id: r.id,
  number: r.number,
  purchaseReceiptId: r.purchaseReceiptId,
  purchaseReceiptNumber: r.purchaseReceiptNumber ?? null,
  partyId: r.partyId,
  returnDate: r.returnDate,
  reason: r.reason ?? null,
  notes: r.notes ?? null,
  status: r.status,
  currency: r.currency,
  totalCost: String(r.totalCost),
  stockMovementId: r.stockMovementId ?? null,
  journalEntryId: r.journalEntryId ?? null,
  postedAt: r.postedAt?.toISOString() ?? null,
  postedBy: r.postedBy ?? null,
  reversedAt: r.reversedAt?.toISOString() ?? null,
  reversedBy: r.reversedBy ?? null,
  reverseReason: r.reverseReason ?? null,
  createdBy: r.createdBy ?? null,
  lines: [...lines].sort((a, b) => a.lineNo - b.lineNo).map(toLineDto),
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})
