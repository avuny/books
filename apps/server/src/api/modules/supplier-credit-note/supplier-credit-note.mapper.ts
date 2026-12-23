import type { SupplierCreditNoteDto, SupplierCreditNoteLineDto } from "@avuny/contracts"
import type { SupplierCreditNoteDetail, SupplierCreditNoteLineDetailRow } from "./supplier-credit-note.types.js"

const toLineDto = (l: SupplierCreditNoteLineDetailRow): SupplierCreditNoteLineDto => ({
  id: l.id,
  supplierCreditNoteId: l.supplierCreditNoteId,
  lineNo: l.lineNo,
  purchaseReturnLineId: l.purchaseReturnLineId,
  purchaseReturnNumber: l.purchaseReturnNumber ?? null,
  vendorBillLineId: l.vendorBillLineId,
  vendorBillId: l.vendorBillId,
  vendorBillNumber: l.vendorBillNumber ?? null,
  itemId: l.itemId,
  itemName: l.itemName ?? null,
  unitId: l.unitId,
  quantity: l.quantity,
  baseQuantity: l.baseQuantity,
  creditValue: String(l.creditValue),
  taxRateBps: l.taxRateBps,
  taxAmount: String(l.taxAmount),
  lineTotalAmount: String(l.lineTotalAmount),
  engineCostAmount: String(l.engineCostAmount),
})

export const toSupplierCreditNoteDto = (d: SupplierCreditNoteDetail): SupplierCreditNoteDto => {
  const r = d.row
  return {
    id: r.id,
    number: r.number,
    partyId: r.partyId,
    partyName: r.partyName ?? null,
    purchaseReceiptId: r.purchaseReceiptId,
    purchaseReceiptNumber: r.purchaseReceiptNumber ?? null,
    creditDate: r.creditDate,
    supplierReference: r.supplierReference ?? null,
    reason: r.reason ?? null,
    notes: r.notes ?? null,
    status: r.status,
    currency: r.currency,
    subtotalAmount: String(r.subtotalAmount),
    taxAmount: String(r.taxAmount),
    totalAmount: String(r.totalAmount),
    withheldAmount: String(r.withheldAmount ?? 0),
    engineCostAmount: String(r.engineCostAmount),
    allocatedAmount: String(r.allocatedAmount),
    refundedAmount: String(r.refundedAmount ?? 0),
    unappliedAmount: String(r.unappliedAmount),
    allocations: d.allocations.map((a) => ({
      vendorBillId: a.vendorBillId,
      vendorBillNumber: a.vendorBillNumber ?? null,
      allocatedAmount: String(a.allocatedAmount),
    })),
    journalEntryId: r.journalEntryId ?? null,
    postedAt: r.postedAt?.toISOString() ?? null,
    postedBy: r.postedBy ?? null,
    reversedAt: r.reversedAt?.toISOString() ?? null,
    reversedBy: r.reversedBy ?? null,
    reverseReason: r.reverseReason ?? null,
    createdBy: r.createdBy ?? null,
    lines: [...d.lines].sort((a, b) => a.lineNo - b.lineNo).map(toLineDto),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }
}
