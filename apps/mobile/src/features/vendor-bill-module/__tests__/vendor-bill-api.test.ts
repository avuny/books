import { describe, expect, it } from 'vitest';
import type { VendorPaymentDto } from '@avuny/contracts/vendor-payment';
import {
  normalizeVendorBill,
  normalizeVendorBillList,
  normalizeVendorPaymentList,
  paymentsForBill,
} from '../vendor-bill-api';
import { normalizeVendor, normalizeVendorList, normalizeVendorOptions } from '../vendors/vendor-api';

/**
 * Fixtures are real contract shapes (VendorBillDtoSchema,
 * VendorPaymentDtoSchema, PartyDtoSchema): field names and value types
 * come from packages/contracts/src/{vendor-bill,vendor-payment,party}/
 * schemas.ts. No field names are invented.
 */
const BILL = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'VB-000123',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  supplierInvoiceNumber: 'INV-99',
  invoiceDate: '2026-11-20',
  dueDate: '2026-12-20',
  paymentTermId: null,
  paymentTermName: null,
  notes: null,
  status: 'POSTED',
  currency: 'USD',
  subtotal: '10000',
  taxAmount: '1500',
  total: '11500',
  withheldAmount: '0',
  netDue: '11500',
  taxDate: null,
  receivedValue: '10000',
  priceVariance: '0',
  paidAmount: '5000',
  creditedAmount: '0',
  outstandingAmount: '6500',
  paymentStatus: 'PARTIALLY_PAID',
  journalEntryId: null,
  postedAt: '2026-11-20T10:00:00.000Z',
  postedBy: null,
  reversedAt: null,
  reversedBy: null,
  reverseReason: null,
  createdBy: null,
  lines: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      lineNo: 1,
      purchaseReceiptLineId: '44444444-4444-4444-8444-444444444444',
      purchaseReceiptId: '55555555-5555-4555-8555-555555555555',
      purchaseReceiptNumber: 'PR-000007',
      itemId: '66666666-6666-4666-8666-666666666666',
      itemName: 'Widget',
      unitId: '77777777-7777-4777-8777-777777777777',
      unitSymbol: 'pcs',
      description: null,
      billedQty: '10',
      billedBaseQty: '10',
      netAmount: '10000',
      taxRateBps: 1500,
      taxCodeId: null,
      taxRateVersionId: null,
      taxInputAmount: null,
      taxAmount: '1500',
      lineTotal: '11500',
      matchedValue: '10000',
    },
  ],
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

const PAYMENT: VendorPaymentDto = {
  id: '88888888-8888-4888-8888-888888888888',
  number: 'VP-000011',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  paymentDate: '2026-11-25',
  method: 'bank',
  referenceNumber: null,
  paymentAccountId: null,
  notes: null,
  status: 'POSTED',
  currency: 'USD',
  amount: '5000',
  journalEntryId: null,
  postedAt: '2026-11-25T10:00:00.000Z',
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

describe('normalizeVendorBillList', () => {
  it('returns the items of a valid envelope', () => {
    const list = normalizeVendorBillList({
      success: true,
      data: { items: [BILL] },
    });
    expect(list.items).toHaveLength(1);
    expect(list.items[0].number).toBe('VB-000123');
    expect(list.items[0].outstandingAmount).toBe('6500');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizeVendorBillList({ success: true, data: { items: 'nope' } }),
    ).toThrow();
    expect(() =>
      normalizeVendorBillList({ success: false, data: { items: [] } }),
    ).toThrow();
  });
});

describe('normalizeVendorBill', () => {
  it('returns the bill of a valid envelope', () => {
    const bill = normalizeVendorBill({ success: true, data: BILL });
    expect(bill.id).toBe(BILL.id);
    expect(bill.lines).toHaveLength(1);
    expect(bill.lines[0].lineTotal).toBe('11500');
  });

  it('rejects a bill with a wrong status value', () => {
    expect(() =>
      normalizeVendorBill({
        success: true,
        data: { ...BILL, status: 'PAID' },
      }),
    ).toThrow();
  });
});

describe('normalizeVendorPaymentList', () => {
  it('returns the payments of a valid envelope', () => {
    const payments = normalizeVendorPaymentList({
      success: true,
      data: { items: [PAYMENT] },
    });
    expect(payments).toHaveLength(1);
    expect(payments[0].allocations[0].amount).toBe('5000');
  });
});

describe('paymentsForBill', () => {
  it('keeps only allocations naming the bill, with the allocated amount', () => {
    const other = {
      ...PAYMENT,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      number: 'VP-000012',
      allocations: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          vendorBillId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          vendorBillNumber: 'VB-000999',
          supplierInvoiceNumber: null,
          amount: '7000',
        },
      ],
    };
    const rows = paymentsForBill(
      [PAYMENT, other],
      '11111111-1111-4111-8111-111111111111',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].payment.number).toBe('VP-000011');
    expect(rows[0].allocatedMinor).toBe('5000');
  });

  it('returns no rows when nothing was allocated to the bill', () => {
    expect(
      paymentsForBill([PAYMENT], 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
    ).toHaveLength(0);
  });
});

describe('normalizeVendorOptions', () => {
  it('returns the option rows of a valid envelope', () => {
    const options = normalizeVendorOptions({
      success: true,
      data: {
        items: [{ id: '22222222-2222-4222-8222-222222222222', name: 'Acme Supplies' }],
        nextCursor: null,
      },
    });
    expect(options).toHaveLength(1);
    expect(options[0].name).toBe('Acme Supplies');
  });
});

describe('normalizeVendorList', () => {
  it('returns the page of a valid envelope', () => {
    const list = normalizeVendorList({
      success: true,
      data: {
        items: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            displayName: 'Acme Supplies',
            partyType: 'ORGANIZATION',
            primaryEmail: 'ap@acme.test',
            primaryPhone: null,
            roles: [{ role: 'VENDOR', isActive: true }],
            createdAt: '2026-11-01T10:00:00.000Z',
            updatedAt: '2026-11-01T10:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
    });
    expect(list.total).toBe(1);
    expect(list.items[0].displayName).toBe('Acme Supplies');
  });
});

describe('normalizeVendor', () => {
  it('returns the party of a valid envelope', () => {
    const vendor = normalizeVendor({
      success: true,
      data: {
        id: '22222222-2222-4222-8222-222222222222',
        partyType: 'ORGANIZATION',
        salutation: null,
        displayName: 'Acme Supplies',
        legalName: 'Acme Supplies LLC',
        taxNumber: '123456',
        website: null,
        notes: null,
        roles: [
          {
            role: 'VENDOR',
            isActive: true,
            createdAt: '2026-11-01T10:00:00.000Z',
            updatedAt: '2026-11-01T10:00:00.000Z',
          },
        ],
        emails: [],
        phones: [],
        addresses: [],
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
    });
    expect(vendor.displayName).toBe('Acme Supplies');
    expect(vendor.roles[0].role).toBe('VENDOR');
  });
});
