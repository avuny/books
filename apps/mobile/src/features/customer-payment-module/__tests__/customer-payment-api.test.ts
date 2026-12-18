import { describe, expect, it } from 'vitest';
import {
  buildCustomerPaymentListQuery,
  filterPaymentsBySearch,
  normalizeCustomerPayment,
  normalizeCustomerPaymentList,
} from '../customer-payment-api';
import {
  buildPaymentCapturePatch,
  buildRecordPaymentPayload,
  isAmountUsable,
} from '../lib/payment-capture';
import type { CustomerPaymentDto } from '@avuny/contracts/customer-payment';

/** Payloads below are copied from the contract schemas
 * (`packages/contracts/src/customer-payment/schemas.ts`,
 * `packages/contracts/src/sync/schemas.ts`) and the shapes the
 * server handlers emit. No response fields are invented. */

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
  amount: '5000',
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
  ],
  createdAt: '2026-12-02T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
} as CustomerPaymentDto;

describe('customer-payment list query', () => {
  it('sends status and partyId only when set', () => {
    expect(buildCustomerPaymentListQuery()).toBe('');
    expect(buildCustomerPaymentListQuery('POSTED')).toBe('status=POSTED');
  });
});

describe('client-side search', () => {
  it('matches number or customer name, case-insensitively', () => {
    expect(filterPaymentsBySearch([payment], 'cp-000001')).toHaveLength(1);
    expect(filterPaymentsBySearch([payment], 'acme')).toHaveLength(1);
    expect(filterPaymentsBySearch([payment], 'other')).toHaveLength(0);
  });
});

describe('customer-payment response normalization', () => {
  it('keeps the list items', () => {
    const data = normalizeCustomerPaymentList({
      success: true,
      data: { items: [payment] },
    });
    expect(data.items[0]?.amount).toBe('5000');
  });

  it('keeps the payment DTO with its allocations', () => {
    const parsed = normalizeCustomerPayment({
      success: true,
      data: payment,
    });
    expect(parsed.status).toBe('POSTED');
    expect(parsed.allocations[0]?.amount).toBe('5000');
  });

  it('rejects a malformed envelope', () => {
    expect(() =>
      normalizeCustomerPayment({ success: true, data: { id: 'x' } }),
    ).toThrow();
  });
});

const formValues = {
  partyId: '33333333-3333-4333-8333-333333333333',
  salesInvoiceId: '11111111-1111-4111-8111-111111111111',
  outstandingMinor: '7540',
  currency: 'USD',
  paymentDate: '2026-12-02',
  method: 'cash' as const,
  amount: '50.00',
  referenceNumber: '',
  notes: '',
};

describe('buildRecordPaymentPayload', () => {
  it('builds a valid online payload in minor units', () => {
    const built = buildRecordPaymentPayload(formValues, 2);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.allocations).toEqual([
      { salesInvoiceId: '11111111-1111-4111-8111-111111111111', amountMinor: '5000' },
    ]);
  });

  it('rejects a missing invoice, zero and over-outstanding amounts', () => {
    expect(
      buildRecordPaymentPayload({ ...formValues, salesInvoiceId: '' }, 2),
    ).toEqual({
      ok: false,
      issues: [{ field: 'salesInvoiceId', message: 'no-invoice' }],
    });
    expect(
      buildRecordPaymentPayload({ ...formValues, amount: '0' }, 2),
    ).toEqual({
      ok: false,
      issues: [{ field: 'amount', message: 'amount-invalid' }],
    });
    expect(
      buildRecordPaymentPayload({ ...formValues, amount: '75.41' }, 2),
    ).toEqual({
      ok: false,
      issues: [{ field: 'amount', message: 'amount-invalid' }],
    });
    expect(
      buildRecordPaymentPayload({ ...formValues, amount: '75.40' }, 2).ok,
    ).toBe(true);
  });

  it('rejects bad money', () => {
    expect(
      buildRecordPaymentPayload({ ...formValues, amount: '12.345' }, 2),
    ).toEqual({
      ok: false,
      issues: [{ field: 'amount', message: 'invalid-money' }],
    });
  });
});

describe('buildPaymentCapturePatch', () => {
  it('builds a valid capture patch with capturedAt', () => {
    const built = buildPaymentCapturePatch(
      formValues,
      2,
      new Date('2026-12-02T10:00:00.000Z'),
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.amountMinor).toBe('5000');
    expect(built.data.capturedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(built.data.salesInvoiceId).toBe(
      '11111111-1111-4111-8111-111111111111',
    );
  });
});

describe('isAmountUsable', () => {
  it('accepts only amounts above zero and within outstanding', () => {
    expect(isAmountUsable('50.00', 2, '7540')).toBe(true);
    expect(isAmountUsable('75.40', 2, '7540')).toBe(true);
    expect(isAmountUsable('75.41', 2, '7540')).toBe(false);
    expect(isAmountUsable('0', 2, '7540')).toBe(false);
    expect(isAmountUsable('abc', 2, '7540')).toBe(false);
  });
});
