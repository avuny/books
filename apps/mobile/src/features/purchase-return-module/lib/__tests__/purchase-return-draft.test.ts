import { describe, expect, it } from 'vitest';
import {
  buildPurchaseReturnInput,
  type PurchaseReturnDraft,
} from '../purchase-return-draft';

const lineId = '11111111-1111-4111-8111-111111111111';
const locationId = '22222222-2222-4222-8222-222222222222';

const base: PurchaseReturnDraft = {
  returnDate: '2026-12-01',
  reason: 'Damaged on arrival',
  notes: '',
  lines: [
    {
      receiptLineId: lineId,
      locationId,
      qty: '2',
      against: 'UNBILLED',
      unbilledCap: '5',
      billedCap: '0',
    },
  ],
};

describe('buildPurchaseReturnInput', () => {
  it('builds a valid input and runs the contracts schema', () => {
    const built = buildPurchaseReturnInput(base);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.lines).toEqual([
      {
        purchaseReceiptLineId: lineId,
        locationId,
        quantity: '2',
        against: 'UNBILLED',
      },
    ]);
  });

  it('reports a bad date and a missing reason per field', () => {
    const built = buildPurchaseReturnInput({
      ...base,
      returnDate: 'bad',
      reason: '  ',
    });
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.issues).toContainEqual({ field: 'returnDate', message: 'required' });
    expect(built.issues).toContainEqual({ field: 'reason', message: 'reason-required' });
  });

  it('reports an over-cap quantity on that receipt line', () => {
    const built = buildPurchaseReturnInput({
      ...base,
      lines: [{ ...base.lines[0]!, qty: '9' }],
    });
    expect(built).toEqual({
      ok: false,
      issues: [{ field: `lines.${lineId}`, message: 'invalid-qty' }],
    });
  });

  it('reports no returned lines as a form-level issue', () => {
    const built = buildPurchaseReturnInput({
      ...base,
      lines: [{ ...base.lines[0]!, qty: '' }],
    });
    expect(built).toEqual({
      ok: false,
      issues: [{ field: 'form', message: 'no-lines' }],
    });
  });
});
