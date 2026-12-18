import { describe, expect, it } from 'vitest';
import {
  allocationsForInvoice,
  buildSalesInvoiceListQuery,
  filterInvoicesBySearch,
  normalizeCustomerPaymentList,
  normalizeSalesInvoice,
  normalizeSalesInvoiceList,
} from '../sales-invoice-api';
import type { SalesInvoiceDto } from '@avuny/contracts/sales-invoice';
import type { CustomerPaymentDto } from '@avuny/contracts/customer-payment';

/** Payloads below are copied from the contract schemas
 * (`packages/contracts/src/sales-invoice/schemas.ts`,
 * `packages/contracts/src/customer-payment/schemas.ts`) and the
 * shapes the server handlers emit. No response fields are invented. */

const invoice = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'INV-000001',
  salesOrderId: '22222222-2222-4222-8222-222222222222',
  salesOrderNumber: 'SO-000001',
  partyId: '33333333-3333-4333-8333-333333333333',
  customerName: 'Acme Corp',
  invoiceDate: '2026-12-01',
  dueDate: '2026-12-31',
  paymentTermId: null,
  paymentTermName: null,
  notes: null,
  status: 'POSTED',
  currency: 'USD',
  subtotal: '11000',
  discountAmount: '0',
  taxAmount: '1540',
  total: '12540',
  withheldAmount: '0',
  netDue: '12540',
  taxDate: null,
  paidAmount: '5000',
  creditedAmount: '0',
  outstandingAmount: '7540',
  paymentStatus: 'PARTIALLY_PAID',
  journalEntryId: null,
  postedAt: '2026-12-01T11:00:00.000Z',
  postedBy: null,
  reversedAt: null,
  reversedBy: null,
  reverseReason: null,
  createdBy: null,
  lines: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      lineNo: 1,
      salesOrderLineId: '55555555-5555-4555-8555-555555555555',
      salesDeliveryLineId: '66666666-6666-4666-8666-666666666666',
      salesDeliveryId: '77777777-7777-4777-8777-777777777777',
      salesDeliveryNumber: 'DLV-000001',
      itemId: '88888888-8888-4888-8888-888888888888',
      itemName: 'Widget',
      unitId: '99999999-9999-4999-8999-999999999999',
      unitSymbol: 'pc',
      documentTaxStatus: 'TAX_RESOLVED',
      description: null,
      quantity: '2',
      baseQuantity: '2',
      unitPrice: '5500',
      discountAmount: '0',
      netAmount: '11000',
      taxRateBps: 1400,
      taxCodeId: null,
      taxRateVersionId: null,
      taxAmount: '1540',
      lineTotal: '12540',
    },
  ],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T11:00:00.000Z',
} as SalesInvoiceDto;

describe('sales-invoice list query', () => {
  it('sends status and partyId only when set', () => {
    expect(buildSalesInvoiceListQuery()).toBe('');
    expect(buildSalesInvoiceListQuery('POSTED')).toBe('status=POSTED');
    expect(
      buildSalesInvoiceListQuery(
        'POSTED',
        '33333333-3333-4333-8333-333333333333',
      ),
    ).toBe(
      'status=POSTED&partyId=33333333-3333-4333-8333-333333333333',
    );
  });
});

describe('client-side search', () => {
  it('matches number or customer name, case-insensitively', () => {
    expect(filterInvoicesBySearch([invoice], 'inv-000001')).toHaveLength(1);
    expect(filterInvoicesBySearch([invoice], 'acme')).toHaveLength(1);
    expect(filterInvoicesBySearch([invoice], 'other')).toHaveLength(0);
    expect(filterInvoicesBySearch([invoice], '')).toHaveLength(1);
  });
});

describe('sales-invoice response normalization', () => {
  it('keeps the list items', () => {
    const data = normalizeSalesInvoiceList({
      success: true,
      data: { items: [invoice] },
    });
    expect(data.items[0]?.outstandingAmount).toBe('7540');
  });

  it('rejects a malformed envelope instead of rendering a wrong record', () => {
    expect(() =>
      normalizeSalesInvoice({ success: true, data: { id: 'x' } }),
    ).toThrow();
  });

  it('keeps the invoice DTO with lines and money fields', () => {
    const parsed = normalizeSalesInvoice({ success: true, data: invoice });
    expect(parsed.total).toBe('12540');
    expect(parsed.paidAmount).toBe('5000');
    expect(parsed.paymentStatus).toBe('PARTIALLY_PAID');
    expect(parsed.lines[0]?.lineTotal).toBe('12540');
  });
});

describe('allocations for one invoice', () => {
  const payment = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    number: 'CP-000001',
    partyId: '33333333-3333-4333-8333-333333333333',
    partyName: 'Acme Corp',
    paymentDate: '2026-12-02',
    method: 'cash',
    referenceNumber: null,
    paymentAccountId: null,
    notes: null,
    status: 'POSTED',
    currency: 'USD',
    amount: '8000',
    journalEntryId: null,
    postedAt: '2026-12-02T10:00:00.000Z',
    postedBy: null,
    reversedAt: null,
    reversedBy: null,
    reverseReason: null,
    createdBy: null,
    allocations: [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        salesInvoiceId: '11111111-1111-4111-8111-111111111111',
        salesInvoiceNumber: 'INV-000001',
        amount: '5000',
      },
      {
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        salesInvoiceId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        salesInvoiceNumber: 'INV-000002',
        amount: '3000',
      },
    ],
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
  } as CustomerPaymentDto;

  it('keeps only the allocations on this invoice', () => {
    const rows = allocationsForInvoice(
      payment,
      '11111111-1111-4111-8111-111111111111',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.amount).toBe('5000');
    expect(
      allocationsForInvoice(payment, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'),
    ).toHaveLength(0);
  });

  it('normalizes the customer-payment list envelope', () => {
    const data = normalizeCustomerPaymentList({
      success: true,
      data: { items: [payment] },
    });
    expect(data.items[0]?.allocations).toHaveLength(2);
  });
});
