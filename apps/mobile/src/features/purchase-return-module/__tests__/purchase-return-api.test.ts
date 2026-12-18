import { describe, expect, it } from 'vitest';
import {
  normalizePurchaseReturn,
  normalizePurchaseReturnList,
  normalizeReturnable,
} from '../purchase-return-api';

/**
 * Fixtures are real contract shapes (PurchaseReturnDtoSchema,
 * ReturnableResponseSchema): field names and value types come from
 * packages/contracts/src/purchase-return/schemas.ts. No field names are
 * invented.
 */
const RETURN_DOC = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  number: 'PRT-000001',
  purchaseReceiptId: '55555555-5555-4555-8555-555555555555',
  purchaseReceiptNumber: 'PR-000007',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  returnDate: '2026-12-05',
  reason: 'Damaged goods',
  notes: null,
  status: 'DRAFT',
  currency: 'USD',
  totalCost: '0',
  stockMovementId: null,
  journalEntryId: null,
  postedAt: null,
  postedBy: null,
  reversedAt: null,
  reversedBy: null,
  reverseReason: null,
  createdBy: null,
  lines: [
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      purchaseReturnId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      lineNo: 1,
      purchaseReceiptLineId: '44444444-4444-4444-8444-444444444444',
      itemId: '77777777-7777-4777-8777-777777777777',
      itemName: 'Widget',
      locationId: '88888888-8888-4888-8888-888888888888',
      locationName: 'A1',
      unitId: '99999999-9999-4999-8999-999999999999',
      unitSymbol: 'pcs',
      baseUnitFactor: '1',
      quantity: '2',
      baseQuantity: '2',
      batchId: null,
      against: 'UNBILLED',
      engineCostAmount: '0',
    },
  ],
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
};

describe('normalizePurchaseReturnList', () => {
  it('returns the returns of a valid envelope', () => {
    const list = normalizePurchaseReturnList({
      success: true,
      data: { items: [RETURN_DOC] },
    });
    expect(list.items).toHaveLength(1);
    expect(list.items[0].number).toBe('PRT-000001');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizePurchaseReturnList({
        success: true,
        data: { items: 'nope' },
      }),
    ).toThrow();
  });
});

describe('normalizePurchaseReturn', () => {
  it('returns the return of a valid envelope', () => {
    const returnDoc = normalizePurchaseReturn({
      success: true,
      data: RETURN_DOC,
    });
    expect(returnDoc.lines[0].against).toBe('UNBILLED');
    expect(returnDoc.lines[0].quantity).toBe('2');
  });

  it('rejects a return with a wrong status value', () => {
    expect(() =>
      normalizePurchaseReturn({
        success: true,
        data: { ...RETURN_DOC, status: 'OPEN' },
      }),
    ).toThrow();
  });
});

describe('normalizeReturnable', () => {
  it('returns the returnable lines of a valid envelope', () => {
    const returnable = normalizeReturnable({
      success: true,
      data: {
        lines: [
          {
            purchaseReceiptLineId: '44444444-4444-4444-8444-444444444444',
            itemId: '77777777-7777-4777-8777-777777777777',
            itemName: 'Widget',
            unitId: '99999999-9999-4999-8999-999999999999',
            baseUnitFactor: '1',
            acceptedBaseQty: '10',
            unbilledReturnableBaseQty: '8',
            billedReturnableBaseQty: '2',
          },
        ],
      },
    });
    expect(returnable.lines).toHaveLength(1);
    expect(returnable.lines[0].unbilledReturnableBaseQty).toBe('8');
    expect(returnable.lines[0].billedReturnableBaseQty).toBe('2');
  });
});
