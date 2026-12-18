import { describe, expect, it } from 'vitest';
import {
  buildSalesOrderListQuery,
  normalizeItem,
  normalizeLocationTree,
  normalizeNumberPreview,
  normalizeSalesOrder,
  normalizeSalesOrderList,
} from '../sales-order-api';

/** Payloads below are copied from the contract schemas
 * (`packages/contracts/src/sales-order/schemas.ts`,
 * `packages/contracts/src/item/schemas.ts`,
 * `packages/contracts/src/warehouse-location/schemas.ts`) and the
 * shapes the server handlers emit. No response fields are invented. */

const listItem = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'SO-000001',
  partyId: '22222222-2222-4222-8222-222222222222',
  partyName: 'Acme Corp',
  orderDate: '2026-12-01',
  requestedDeliveryDate: null,
  currency: 'USD',
  status: 'DRAFT',
  totalAmount: '12550',
  lineCount: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('sales-order list query', () => {
  it('sends page, status and search only when set', () => {
    expect(
      buildSalesOrderListQuery({ page: 1, pageSize: 20 }),
    ).toBe('page=1&pageSize=20');
    expect(
      buildSalesOrderListQuery({
        page: 2,
        pageSize: 20,
        status: 'CONFIRMED',
        search: 'SO-000',
      }),
    ).toBe('page=2&pageSize=20&search=SO-000&status=CONFIRMED');
  });
});

describe('sales-order response normalization', () => {
  it('keeps the list page and total', () => {
    const data = normalizeSalesOrderList({
      success: true,
      data: { items: [listItem], page: 1, pageSize: 20, total: 1 },
    });
    expect(data.total).toBe(1);
    expect(data.items[0]?.number).toBe('SO-000001');
  });

  it('rejects a malformed envelope instead of rendering a wrong list', () => {
    expect(() =>
      normalizeSalesOrderList({ success: true, data: { items: [] } }),
    ).toThrow();
  });

  it('keeps the order DTO with lines and lifecycle timestamps', () => {
    const order = normalizeSalesOrder({
      success: true,
      data: {
        id: '11111111-1111-4111-8111-111111111111',
        number: 'SO-000001',
        partyId: '22222222-2222-4222-8222-222222222222',
        partyName: 'Acme Corp',
        orderDate: '2026-12-01',
        requestedDeliveryDate: null,
        paymentTermId: null,
        paymentTermName: null,
        paymentTermMethod: null,
        paymentTermDays: null,
        currency: 'USD',
        warehouseId: null,
        warehouseName: null,
        customerReference: null,
        notes: null,
        status: 'CONFIRMED',
        subtotalAmount: '11000',
        discountAmount: '0',
        taxAmount: '1550',
        totalAmount: '12550',
        withheldAmount: '0',
        taxDate: null,
        closeReason: null,
        createdBy: null,
        createdByName: 'Khaled',
        confirmedAt: '2026-12-01T11:00:00.000Z',
        confirmedBy: null,
        closedAt: null,
        cancelledAt: null,
        lines: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            salesOrderId: '11111111-1111-4111-8111-111111111111',
            lineNo: 1,
            itemId: '44444444-4444-4444-8444-444444444444',
            itemName: 'Widget',
            itemSku: 'W-1',
            description: null,
            warehouseId: '55555555-5555-4555-8555-555555555555',
            warehouseName: 'Main',
            locationId: '66666666-6666-4666-8666-666666666666',
            locationName: 'A1',
            locationCode: 'A1',
            unitId: '77777777-7777-4777-8777-777777777777',
            unitName: 'Piece',
            unitSymbol: 'pc',
            documentTaxStatus: 'TAX_RESOLVED',
            baseUnitFactor: '1',
            orderedQty: '2',
            orderedBaseQty: '2',
            reservedBaseQty: '2',
            deliveredBaseQty: '0',
            invoicedBaseQty: '0',
            cancelledBaseQty: '0',
            openToDeliverBaseQty: '2',
            unreservedOpenBaseQty: '0',
            unitPrice: '5500',
            discountAmount: '0',
            discountRateBps: 0,
            taxRateBps: 1400,
            taxCodeId: null,
            taxRateVersionId: null,
            lineNetAmount: '11000',
            taxAmount: '1540',
            lineTotalAmount: '12540',
            requestedDeliveryDate: null,
            notes: null,
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T11:00:00.000Z',
      },
    });
    expect(order.status).toBe('CONFIRMED');
    expect(order.lines).toHaveLength(1);
    expect(order.lines[0]?.itemName).toBe('Widget');
    expect(order.confirmedAt).toBe('2026-12-01T11:00:00.000Z');
  });

  it('keeps the number preview (advisory number, today, currency)', () => {
    const preview = normalizeNumberPreview({
      success: true,
      data: { number: 'SO-000042', today: '2026-12-01', currency: 'USD' },
    });
    expect(preview.currency).toBe('USD');
    expect(preview.today).toBe('2026-12-01');
  });
});

describe('picker normalisers', () => {
  it('keeps the item DTO with its base unit', () => {
    const item = normalizeItem({
      success: true,
      data: {
        id: '44444444-4444-4444-8444-444444444444',
        orgId: '88888888-8888-4888-8888-888888888888',
        name: 'Widget',
        description: null,
        sku: 'W-1',
        barcode: null,
        categoryId: '99999999-9999-4999-8999-999999999999',
        categoryName: 'General',
        unitMode: 'collection',
        baseUnit: {
          id: '77777777-7777-4777-8777-777777777777',
          orgId: null,
          name: 'Piece',
          symbol: 'pc',
          type: 'count',
          isActive: true,
          isSystem: true,
          createdAt: '2026-11-01T10:00:00.000Z',
          updatedAt: '2026-11-01T10:00:00.000Z',
        },
        unitCollectionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        canAssembled: false,
        isReturnable: true,
        isInventoryTracked: true,
        isBatchTracked: false,
        isExpiryTracked: false,
        inventoryValuationMethod: 'fifo',
        isActive: true,
        allowNegativeStock: false,
        reorderPoint: null,
        costPrice: '4000',
        sellingPrice: '5500',
        unitPrices: [],
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
    });
    expect(item.baseUnit.symbol).toBe('pc');
    expect(item.sellingPrice).toBe('5500');
  });

  it('keeps the location tree', () => {
    const tree = normalizeLocationTree({
      success: true,
      data: {
        items: [
          {
            id: '66666666-6666-4666-8666-666666666666',
            parentId: null,
            code: 'A1',
            fullCode: 'A1',
            name: 'Shelf A1',
            type: 'shelf',
            purpose: 'storage',
            treeDepth: 0,
            sortOrder: 1,
            isStockable: true,
            isActive: true,
            isBlocked: false,
            hasChildren: false,
          },
        ],
      },
    });
    expect(tree.items[0]?.isStockable).toBe(true);
  });
});
