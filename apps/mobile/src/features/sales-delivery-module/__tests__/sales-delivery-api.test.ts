import { describe, expect, it } from 'vitest';
import {
  normalizeSalesDelivery,
  normalizeSalesDeliveryList,
} from '../sales-delivery-api';

/** Payloads below are copied from the contract schema
 * (`packages/contracts/src/sales-delivery/schemas.ts`) and the shape
 * the server handler emits. No response fields are invented. */

const delivery = {
  id: '77777777-7777-4777-8777-777777777777',
  number: 'DLV-000001',
  salesOrderId: '11111111-1111-4111-8111-111111111111',
  salesOrderNumber: 'SO-000001',
  partyId: '33333333-3333-4333-8333-333333333333',
  partyName: 'Acme Corp',
  deliveryDate: '2026-12-02',
  carrier: null,
  trackingNumber: null,
  notes: null,
  status: 'POSTED',
  currency: 'USD',
  totalCost: '8000',
  stockMovementId: null,
  journalEntryId: null,
  postedAt: '2026-12-02T10:00:00.000Z',
  postedBy: null,
  reversedAt: null,
  reversedBy: null,
  reverseReason: null,
  createdBy: null,
  lines: [
    {
      id: '88888888-8888-4888-8888-888888888888',
      salesDeliveryId: '77777777-7777-4777-8777-777777777777',
      lineNo: 1,
      salesOrderLineId: '55555555-5555-4555-8555-555555555555',
      itemId: '44444444-4444-4444-8444-444444444444',
      itemName: 'Widget',
      descriptionSnapshot: null,
      warehouseId: '99999999-9999-4999-8999-999999999999',
      locationId: '66666666-6666-4666-8666-666666666666',
      locationName: 'Shelf A1',
      unitId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      unitSymbol: 'pc',
      baseUnitFactor: '1',
      quantity: '2',
      baseQuantity: '2',
      costAmount: '8000',
      notes: null,
    },
  ],
  createdAt: '2026-12-02T09:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

describe('sales-delivery response normalization', () => {
  it('keeps the per-order list', () => {
    const data = normalizeSalesDeliveryList({
      success: true,
      data: { items: [delivery] },
    });
    expect(data.items[0]?.number).toBe('DLV-000001');
  });

  it('keeps the delivery DTO with lines and cost', () => {
    const parsed = normalizeSalesDelivery({
      success: true,
      data: delivery,
    });
    expect(parsed.status).toBe('POSTED');
    expect(parsed.totalCost).toBe('8000');
    expect(parsed.lines[0]?.quantity).toBe('2');
    expect(parsed.lines[0]?.costAmount).toBe('8000');
  });

  it('rejects a malformed envelope', () => {
    expect(() =>
      normalizeSalesDelivery({ success: true, data: { id: 'x' } }),
    ).toThrow();
  });
});
