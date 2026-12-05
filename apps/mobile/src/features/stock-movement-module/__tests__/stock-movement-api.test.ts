import { describe, expect, it } from 'vitest';
import {
  buildStockMovementQuery,
  normalizeItemStock,
  normalizeStockBalanceList,
  normalizeStockMovement,
  normalizeStockMovementHistory,
} from '../stock-movement-api';

/** Payloads are copied from the shapes the server handlers emit
 * (`apps/server/src/api/modules/stock-movement/`) and the contracts
 * schemas. No response fields are invented. */

const historyRow = {
  lineId: '10000000-0000-4000-8000-000000000001',
  movementId: '10000000-0000-4000-8000-000000000002',
  lineNo: 1,
  type: 'purchase',
  postedAt: '2026-12-01T10:00:00.000Z',
  sourceType: 'purchase_receipt',
  sourceId: null,
  sourceRef: 'PR-1',
  isReversal: false,
  itemId: '10000000-0000-4000-8000-000000000003',
  itemName: 'Cement',
  baseUnitSymbol: 'kg',
  batchId: null,
  fromLocationId: '10000000-0000-4000-8000-000000000004',
  fromWarehouseType: 'virtual',
  toLocationId: '10000000-0000-4000-8000-000000000006',
  toWarehouseType: 'physical',
  quantity: '10',
  runningBalance: '10',
};

describe('stock-movement response normalization', () => {
  it('accepts a valid history envelope and keeps the server running balance verbatim', () => {
    const response = normalizeStockMovementHistory({
      success: true,
      data: { items: [historyRow], page: 1, pageSize: 20, total: 1 },
    });
    expect(response.total).toBe(1);
    expect(response.items[0]?.runningBalance).toBe('10');
    expect(response.items[0]?.quantity).toBe('10');
  });

  it('rejects an envelope without success:true', () => {
    expect(() =>
      normalizeStockMovementHistory({
        success: false,
        data: { items: [], page: 1, pageSize: 20, total: 0 },
      }),
    ).toThrow();
  });

  it('fills missing nullable fields with null and derives IN from a physical destination', () => {
    const row = normalizeStockMovement({
      ...historyRow,
      direction: undefined,
      itemName: undefined,
    } as never);
    expect(row.itemName).toBeNull();
    expect(row.direction).toBe('IN');
  });

  it('derives OUT when the physical side is the source', () => {
    const row = normalizeStockMovement({
      ...historyRow,
      direction: undefined,
      fromWarehouseType: 'physical',
      toWarehouseType: 'virtual',
    } as never);
    expect(row.direction).toBe('OUT');
  });

  it('accepts a balances envelope', () => {
    const response = normalizeStockBalanceList({
      success: true,
      data: {
        items: [
          {
            warehouseId: '10000000-0000-4000-8000-000000000007',
            locationId: '10000000-0000-4000-8000-000000000006',
            itemId: '10000000-0000-4000-8000-000000000003',
            batchId: null,
            quantity: '5',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
    });
    expect(response.items[0]?.quantity).toBe('5');
  });

  it('accepts an item-stock envelope', () => {
    const stock = normalizeItemStock({
      success: true,
      data: {
        itemId: '10000000-0000-4000-8000-000000000003',
        onHand: '25',
        inTransit: '0',
        reserved: '0',
        onOrder: '0',
        available: '25',
        warehouses: [],
      },
    });
    expect(stock.onHand).toBe('25');
    expect(stock.available).toBe('25');
  });
});

describe('buildStockMovementQuery', () => {
  it('sends only set params', () => {
    expect(
      buildStockMovementQuery({ page: 2, pageSize: 20, type: 'sale' }),
    ).toBe('page=2&pageSize=20&type=sale');
    expect(buildStockMovementQuery({ page: 1, pageSize: 20 })).toBe(
      'page=1&pageSize=20',
    );
  });
});
