import { describe, expect, it } from 'vitest';
import {
  buildSalesOrderPayload,
  emptySalesOrderLine,
  type SalesOrderFormValues,
} from '../lib/build-payload';

const base: SalesOrderFormValues = {
  partyId: '22222222-2222-4222-8222-222222222222',
  orderDate: '2026-12-01',
  requestedDeliveryDate: '',
  paymentTermId: '',
  warehouseId: '55555555-5555-4555-8555-555555555555',
  customerReference: '',
  notes: '',
  lines: [
    {
      ...emptySalesOrderLine(),
      itemId: '44444444-4444-4444-8444-444444444444',
      itemName: 'Widget',
      locationId: '66666666-6666-4666-8666-666666666666',
      locationName: 'Shelf A1',
      unitId: '77777777-7777-4777-8777-777777777777',
      unitSymbol: 'pc',
      orderedQty: '2',
      unitPrice: '55.00',
      discountRate: '10',
      taxRate: '14',
    },
  ],
};

describe('buildSalesOrderPayload', () => {
  it('converts money and rates to the contract payload', () => {
    const built = buildSalesOrderPayload(base, 2);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.partyId).toBe(base.partyId);
    expect(built.data.lines[0]?.unitPrice).toBe('5500');
    expect(built.data.lines[0]?.discountRateBps).toBe(1000);
    expect(built.data.lines[0]?.taxRateBps).toBe(1400);
    expect(built.data.lines[0]?.discountAmount).toBe('0');
  });

  it('sends a fixed discount amount instead of a rate', () => {
    const built = buildSalesOrderPayload(
      {
        ...base,
        lines: [
          {
            ...base.lines[0]!,
            discountMode: 'amount',
            discountRate: '',
            discountAmount: '5.50',
          },
        ],
      },
      2,
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.lines[0]?.discountAmount).toBe('550');
    expect(built.data.lines[0]?.discountRateBps).toBe(0);
  });

  it('rejects both a discount rate and a discount amount', () => {
    const built = buildSalesOrderPayload(
      {
        ...base,
        lines: [
          {
            ...base.lines[0]!,
            discountRate: '10',
            discountAmount: '5.00',
          },
        ],
      },
      2,
    );
    expect(built).toEqual({
      ok: false,
      issues: [{ field: 'lines.0.discountRate', message: 'rate-conflict' }],
    });
  });

  it('rejects bad money and bad rates by kind', () => {
    expect(
      buildSalesOrderPayload(
        {
          ...base,
          lines: [{ ...base.lines[0]!, unitPrice: '12.345' }],
        },
        2,
      ),
    ).toEqual({
      ok: false,
      issues: [{ field: 'lines.0.unitPrice', message: 'invalid-money' }],
    });
    expect(
      buildSalesOrderPayload(
        {
          ...base,
          lines: [{ ...base.lines[0]!, taxRate: '101' }],
        },
        2,
      ),
    ).toEqual({
      ok: false,
      issues: [{ field: 'lines.0.taxRate', message: 'invalid-rate' }],
    });
  });

  it('requires at least one picked line', () => {
    expect(buildSalesOrderPayload({ ...base, lines: [] }, 2)).toEqual({
      ok: false,
      issues: [{ field: 'form', message: 'no-lines' }],
    });
    expect(
      buildSalesOrderPayload(
        { ...base, lines: [emptySalesOrderLine()] },
        2,
      ),
    ).toEqual({
      ok: false,
      issues: [{ field: 'form', message: 'no-lines' }],
    });
  });

  it('fails contract validation on a bad date', () => {
    const built = buildSalesOrderPayload({ ...base, orderDate: '12/01/2026' }, 2);
    expect(built.ok).toBe(false);
  });

  it('reports the failing field, keeping the form line index', () => {
    // The first line is a blank the user never picked; the issue must
    // land on the second line card, not the first.
    const built = buildSalesOrderPayload(
      {
        ...base,
        partyId: '',
        lines: [emptySalesOrderLine(), { ...base.lines[0]!, unitPrice: '12.345' }],
      },
      2,
    );
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.issues).toContainEqual({
      field: 'lines.1.unitPrice',
      message: 'invalid-money',
    });
    const missingCustomer = buildSalesOrderPayload({ ...base, partyId: '' }, 2);
    expect(missingCustomer.ok).toBe(false);
    if (missingCustomer.ok) return;
    expect(missingCustomer.issues).toContainEqual({
      field: 'partyId',
      message: 'required',
    });
  });
});
