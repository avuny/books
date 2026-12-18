import { describe, expect, it } from 'vitest';
import {
  buildPurchaseOrderInput,
  type PurchaseOrderDraft,
} from '../purchase-order-draft';

const base: PurchaseOrderDraft = {
  vendorId: '11111111-1111-4111-8111-111111111111',
  orderDate: '2026-12-01',
  expectedDeliveryDate: '',
  paymentTermId: null,
  warehouseId: '22222222-2222-4222-8222-222222222222',
  supplierReference: '',
  notes: '',
  lines: [
    {
      itemId: '33333333-3333-4333-8333-333333333333',
      locationId: '44444444-4444-4444-8444-444444444444',
      unitId: '55555555-5555-4555-8555-555555555555',
      orderedQty: '2',
      unitPriceMajor: '55.00',
      taxRateBps: 1400,
    },
  ],
};

describe('buildPurchaseOrderInput', () => {
  it('builds a valid input and runs the contracts schema', () => {
    const built = buildPurchaseOrderInput(base, 'USD');
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.partyId).toBe(base.vendorId);
    expect(built.data.lines[0]?.unitPrice).toBe('5500');
    expect(built.data.lines[0]?.taxRateBps).toBe(1400);
  });

  it('reports missing header fields per field', () => {
    const built = buildPurchaseOrderInput(
      { ...base, vendorId: null, warehouseId: null, orderDate: 'bad' },
      'USD',
    );
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.issues).toContainEqual({ field: 'vendorId', message: 'required' });
    expect(built.issues).toContainEqual({ field: 'warehouseId', message: 'required' });
    expect(built.issues).toContainEqual({ field: 'orderDate', message: 'required' });
  });

  it('reports no lines as a form-level issue', () => {
    const built = buildPurchaseOrderInput({ ...base, lines: [] }, 'USD');
    expect(built).toEqual({
      ok: false,
      issues: [{ field: 'form', message: 'no-lines' }],
    });
  });

  it('reports a bad line price on that line', () => {
    const built = buildPurchaseOrderInput(
      {
        ...base,
        lines: [{ ...base.lines[0]!, unitPriceMajor: '12.345' }],
      },
      'USD',
    );
    expect(built).toEqual({
      ok: false,
      issues: [{ field: 'lines.0.unitPrice', message: 'invalid-money' }],
    });
  });
});
