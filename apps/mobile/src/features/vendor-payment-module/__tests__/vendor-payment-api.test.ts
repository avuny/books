import { describe, expect, it } from 'vitest';
import {
  isPayableBill,
  normalizeVendorPayment,
  normalizeVendorPaymentList,
} from '../vendor-payment-api';

/**
 * Fixtures are real contract shapes (VendorPaymentDtoSchema): field
 * names and value types come from
 * packages/contracts/src/vendor-payment/schemas.ts. No field names are
 * invented.
 */
const PAYMENT = {
  id: '88888888-8888-4888-8888-888888888888',
  number: 'VP-000011',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  paymentDate: '2026-11-25',
  method: 'bank',
  referenceNumber: 'REF-1',
  paymentAccountId: null,
  notes: null,
  status: 'DRAFT',
  currency: 'USD',
  amount: '5000',
  journalEntryId: null,
  postedAt: null,
  postedBy: null,
  reversedAt: null,
  reversedBy: null,
  reverseReason: null,
  createdBy: null,
  allocations: [
    {
      id: '99999999-9999-4999-8999-999999999999',
      vendorBillId: '11111111-1111-4111-8111-111111111111',
      vendorBillNumber: 'VB-000123',
      supplierInvoiceNumber: 'INV-99',
      amount: '5000',
    },
  ],
  createdAt: '2026-11-25T10:00:00.000Z',
  updatedAt: '2026-11-25T10:00:00.000Z',
};

describe('normalizeVendorPaymentList', () => {
  it('returns the payments of a valid envelope', () => {
    const list = normalizeVendorPaymentList({
      success: true,
      data: { items: [PAYMENT] },
    });
    expect(list.items).toHaveLength(1);
    expect(list.items[0].number).toBe('VP-000011');
    expect(list.items[0].status).toBe('DRAFT');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizeVendorPaymentList({ success: true, data: { items: 'nope' } }),
    ).toThrow();
  });
});

describe('normalizeVendorPayment', () => {
  it('returns the payment of a valid envelope', () => {
    const payment = normalizeVendorPayment({ success: true, data: PAYMENT });
    expect(payment.allocations[0].amount).toBe('5000');
  });

  it('rejects a payment with a wrong method value', () => {
    expect(() =>
      normalizeVendorPayment({
        success: true,
        data: { ...PAYMENT, method: 'card' },
      }),
    ).toThrow();
  });
});

describe('isPayableBill', () => {
  it('accepts posted bills with outstanding money only', () => {
    expect(
      isPayableBill({ status: 'POSTED', outstandingAmount: '6500' }),
    ).toBe(true);
    expect(isPayableBill({ status: 'POSTED', outstandingAmount: '0' })).toBe(
      false,
    );
    expect(isPayableBill({ status: 'DRAFT', outstandingAmount: '6500' })).toBe(
      false,
    );
    expect(
      isPayableBill({ status: 'REVERSED', outstandingAmount: '6500' }),
    ).toBe(false);
  });
});
