import { describe, expect, it } from 'vitest';
import {
  normalizePurchaseReceipt,
  normalizePurchaseReceiptList,
} from '../purchase-receipt-api';

/**
 * Fixtures are real contract shapes (PurchaseReceiptDtoSchema): field
 * names and value types come from
 * packages/contracts/src/purchase-receipt/schemas.ts. No field names are
 * invented.
 */
const RECEIPT = {
  id: '55555555-5555-4555-8555-555555555555',
  number: 'PR-000007',
  purchaseOrderId: '11111111-1111-4111-8111-111111111111',
  purchaseOrderNumber: 'PO-000042',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  receiptDate: '2026-12-03',
  supplierDeliveryReference: 'DN-1',
  notes: null,
  status: 'POSTED',
  currency: 'USD',
  totalValue: '10000',
  stockMovementId: null,
  journalEntryId: null,
  billStatus: 'AWAITING_BILL',
  postedAt: '2026-12-03T10:00:00.000Z',
  postedBy: null,
  reversedAt: null,
  reversedBy: null,
  reverseReason: null,
  createdBy: null,
  lines: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      purchaseReceiptId: '55555555-5555-4555-8555-555555555555',
      lineNo: 1,
      purchaseOrderLineId: '66666666-6666-4666-8666-666666666666',
      itemId: '77777777-7777-4777-8777-777777777777',
      itemName: 'Widget',
      warehouseId: '33333333-3333-4333-8333-333333333333',
      locationId: '88888888-8888-4888-8888-888888888888',
      locationName: 'A1',
      unitId: '99999999-9999-4999-8999-999999999999',
      unitSymbol: 'pcs',
      baseUnitFactor: '1',
      receivedQty: '10',
      acceptedQty: '10',
      rejectedQty: '0',
      receivedBaseQty: '10',
      acceptedBaseQty: '10',
      rejectedBaseQty: '0',
      isDirect: false,
      batchId: null,
      expiresOn: null,
      unitCostSnapshot: '1000',
      receiptValue: '10000',
      rejectionReason: null,
      notes: null,
    },
  ],
  createdAt: '2026-12-03T10:00:00.000Z',
  updatedAt: '2026-12-03T10:00:00.000Z',
};

describe('normalizePurchaseReceiptList', () => {
  it('returns the receipts of a valid envelope', () => {
    const list = normalizePurchaseReceiptList({
      success: true,
      data: { items: [RECEIPT] },
    });
    expect(list.items).toHaveLength(1);
    expect(list.items[0].number).toBe('PR-000007');
    expect(list.items[0].billStatus).toBe('AWAITING_BILL');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizePurchaseReceiptList({
        success: true,
        data: { items: 'nope' },
      }),
    ).toThrow();
  });
});

describe('normalizePurchaseReceipt', () => {
  it('returns the receipt of a valid envelope', () => {
    const receipt = normalizePurchaseReceipt({ success: true, data: RECEIPT });
    expect(receipt.lines[0].receiptValue).toBe('10000');
  });

  it('rejects a receipt with a wrong bill status value', () => {
    expect(() =>
      normalizePurchaseReceipt({
        success: true,
        data: { ...RECEIPT, billStatus: 'PAID' },
      }),
    ).toThrow();
  });
});
