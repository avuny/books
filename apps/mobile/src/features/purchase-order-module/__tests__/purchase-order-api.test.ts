import { describe, expect, it } from 'vitest';
import {
  normalizeItemList,
  normalizeLocationList,
  normalizeNumberPreview,
  normalizePaymentTermList,
  normalizePurchaseOrder,
  normalizePurchaseOrderList,
  normalizeWarehouseList,
} from '../purchase-order-api';

/**
 * Fixtures are real contract shapes (PurchaseOrderDtoSchema,
 * PurchaseOrderOffsetListResponseSchema, ItemOffsetListResponseSchema,
 * WarehouseOffsetListResponseSchema,
 * WarehouseLocationOffsetListResponseSchema,
 * PaymentTermListResponseSchema): field names and value types come from
 * packages/contracts/src/{purchase-order,item,warehouse,
 * warehouse-location,payment-term}/schemas.ts. No field names are
 * invented.
 */
const ORDER = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'PO-000042',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  orderDate: '2026-12-01',
  expectedDeliveryDate: '2026-12-10',
  paymentTermId: null,
  paymentTermName: null,
  paymentTermMethod: null,
  paymentTermDays: null,
  currency: 'USD',
  warehouseId: '33333333-3333-4333-8333-333333333333',
  warehouseName: 'Main',
  supplierReference: 'ACME-1',
  notes: null,
  status: 'DRAFT',
  subtotalAmount: '10000',
  discountAmount: '0',
  taxAmount: '1500',
  totalAmount: '11500',
  withheldAmount: '0',
  taxDate: null,
  closeReason: null,
  createdBy: null,
  createdByName: null,
  confirmedAt: null,
  confirmedBy: null,
  closedAt: null,
  cancelledAt: null,
  lines: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      purchaseOrderId: '11111111-1111-4111-8111-111111111111',
      lineNo: 1,
      itemId: '55555555-5555-4555-8555-555555555555',
      itemName: 'Widget',
      itemSku: 'W-1',
      description: null,
      warehouseId: '33333333-3333-4333-8333-333333333333',
      warehouseName: 'Main',
      locationId: '66666666-6666-4666-8666-666666666666',
      locationName: 'A1',
      locationCode: 'A1',
      unitId: '77777777-7777-4777-8777-777777777777',
      unitName: 'Piece',
      unitSymbol: 'pcs',
      baseUnitFactor: '1',
      orderedQty: '10',
      orderedBaseQty: '10',
      shippedBaseQty: '0',
      receivedBaseQty: '0',
      acceptedBaseQty: '0',
      rejectedBaseQty: '0',
      invoicedBaseQty: '0',
      cancelledBaseQty: '0',
      unshippedBaseQty: '10',
      inTransitBaseQty: '0',
      unitPrice: '1000',
      discountAmount: '0',
      discountRateBps: 0,
      taxRateBps: 1500,
      taxCodeId: null,
      taxRateVersionId: null,
      lineNetAmount: '10000',
      taxAmount: '1500',
      lineTotalAmount: '11500',
      expectedDeliveryDate: null,
      notes: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const LIST_ITEM = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'PO-000042',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Supplies',
  orderDate: '2026-12-01',
  expectedDeliveryDate: '2026-12-10',
  currency: 'USD',
  status: 'DRAFT',
  totalAmount: '11500',
  lineCount: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('normalizePurchaseOrderList', () => {
  it('returns the page of a valid envelope', () => {
    const list = normalizePurchaseOrderList({
      success: true,
      data: { items: [LIST_ITEM], page: 1, pageSize: 20, total: 1 },
    });
    expect(list.total).toBe(1);
    expect(list.items[0].number).toBe('PO-000042');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizePurchaseOrderList({
        success: true,
        data: { items: [LIST_ITEM], page: 1, pageSize: 20 },
      }),
    ).toThrow();
  });
});

describe('normalizePurchaseOrder', () => {
  it('returns the order of a valid envelope', () => {
    const order = normalizePurchaseOrder({ success: true, data: ORDER });
    expect(order.number).toBe('PO-000042');
    expect(order.lines[0].lineTotalAmount).toBe('11500');
  });

  it('rejects an order with a wrong status value', () => {
    expect(() =>
      normalizePurchaseOrder({
        success: true,
        data: { ...ORDER, status: 'OPEN' },
      }),
    ).toThrow();
  });
});

describe('normalizeNumberPreview', () => {
  it('returns the preview of a valid envelope', () => {
    const preview = normalizeNumberPreview({
      success: true,
      data: { number: 'PO-000043', today: '2026-12-01', currency: 'USD' },
    });
    expect(preview.number).toBe('PO-000043');
    expect(preview.today).toBe('2026-12-01');
  });
});

describe('normalizeItemList', () => {
  it('returns the items of a valid envelope', () => {
    const items = normalizeItemList({
      success: true,
      data: {
        items: [
          {
            id: '55555555-5555-4555-8555-555555555555',
            name: 'Widget',
            sku: 'W-1',
            barcode: null,
            categoryId: '88888888-8888-4888-8888-888888888888',
            categoryName: 'General',
            baseUnit: {
              id: '77777777-7777-4777-8777-777777777777',
              orgId: null,
              name: 'Piece',
              symbol: 'pcs',
              type: 'count',
              isActive: true,
              isSystem: true,
              createdAt: '2026-11-01T10:00:00.000Z',
              updatedAt: '2026-11-01T10:00:00.000Z',
            },
            isInventoryTracked: true,
            isBatchTracked: true,
            isExpiryTracked: false,
            isActive: true,
            createdAt: '2026-11-01T10:00:00.000Z',
            updatedAt: '2026-11-01T10:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
    });
    expect(items).toHaveLength(1);
    expect(items[0].baseUnit.symbol).toBe('pcs');
  });
});

describe('normalizeWarehouseList', () => {
  it('returns the warehouses of a valid envelope', () => {
    const warehouses = normalizeWarehouseList({
      success: true,
      data: {
        items: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            code: 'MAIN',
            name: 'Main',
            type: 'physical',
            isDefault: true,
            isSystem: false,
            isActive: true,
            updatedAt: '2026-11-01T10:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
    });
    expect(warehouses[0].isDefault).toBe(true);
  });
});

describe('normalizeLocationList', () => {
  it('returns the locations of a valid envelope', () => {
    const locations = normalizeLocationList({
      success: true,
      data: {
        items: [
          {
            id: '66666666-6666-4666-8666-666666666666',
            warehouseId: '33333333-3333-4333-8333-333333333333',
            parentId: null,
            code: 'A1',
            fullCode: 'MAIN/A1',
            name: 'A1',
            type: 'shelf',
            purpose: 'storage',
            treeDepth: 1,
            barcode: null,
            sortOrder: 0,
            isStockable: true,
            isPickable: true,
            isReceivable: true,
            isBlocked: false,
            isActive: true,
            effectiveIsBlocked: false,
            updatedAt: '2026-11-01T10:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
    });
    expect(locations[0].fullCode).toBe('MAIN/A1');
  });
});

describe('normalizePaymentTermList', () => {
  it('returns the terms of a valid envelope', () => {
    const terms = normalizePaymentTermList({
      success: true,
      data: {
        items: [
          {
            id: '99999999-9999-4999-8999-999999999999',
            code: 'NET30',
            name: 'Net 30',
            method: 'NET_DAYS',
            days: 30,
            isActive: true,
            isSystem: false,
            sortOrder: 0,
            createdAt: '2026-11-01T10:00:00.000Z',
            updatedAt: '2026-11-01T10:00:00.000Z',
          },
        ],
        max: 10,
        total: 1,
      },
    });
    expect(terms[0].method).toBe('NET_DAYS');
  });
});
