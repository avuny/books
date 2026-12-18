import { describe, expect, it } from 'vitest';
import {
  buildVendorPaymentInput,
  type VendorPaymentDraft,
} from '../vendor-payment-draft';

const toMinor = (amountMajor: string) => {
  const [whole, frac = ''] = amountMajor.split('.');
  return String(Number(whole ?? '0') * 100 + Number((frac + '00').slice(0, 2)));
};

const base: VendorPaymentDraft = {
  vendorId: '11111111-1111-4111-8111-111111111111',
  paymentDate: '2026-12-01',
  method: 'bank',
  reference: '',
  notes: '',
  allocations: [
    {
      billId: '22222222-2222-4222-8222-222222222222',
      currency: 'USD',
      amountMajor: '100.00',
    },
  ],
};

describe('buildVendorPaymentInput', () => {
  it('builds a valid input and runs the contracts schema', () => {
    const built = buildVendorPaymentInput(base, toMinor);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.partyId).toBe(base.vendorId);
    expect(built.data.allocations[0]?.amountMinor).toBe('10000');
  });

  it('reports missing vendor and date per field', () => {
    const built = buildVendorPaymentInput(
      { ...base, vendorId: null, paymentDate: 'bad' },
      toMinor,
    );
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.issues).toContainEqual({ field: 'vendorId', message: 'required' });
    expect(built.issues).toContainEqual({ field: 'paymentDate', message: 'required' });
  });

  it('reports no allocations as a form-level issue', () => {
    const built = buildVendorPaymentInput({ ...base, allocations: [] }, toMinor);
    expect(built).toEqual({
      ok: false,
      issues: [{ field: 'form', message: 'no-allocations' }],
    });
  });

  it('reports a zero allocation amount on that row', () => {
    const built = buildVendorPaymentInput(
      {
        ...base,
        allocations: [{ ...base.allocations[0]!, amountMajor: '0.00' }],
      },
      toMinor,
    );
    expect(built).toEqual({
      ok: false,
      issues: [{ field: 'allocations.0', message: 'amount-invalid' }],
    });
  });
});
