import { describe, expect, it } from 'vitest';
import type { StockMovementLineHistoryItem } from '@avuny/contracts/stock-movement';
import {
  formatMovementQuantity,
  getPhysicalMovementDisplay,
} from './stock-movement-display';

function row(
  overrides: Partial<StockMovementLineHistoryItem>,
): StockMovementLineHistoryItem {
  return {
    lineId: '00000000-0000-0000-0000-000000000001',
    movementId: '00000000-0000-0000-0000-000000000002',
    lineNo: 1,
    type: 'purchase',
    postedAt: '2026-12-01T10:00:00.000Z',
    sourceType: 'purchase_receipt',
    sourceId: null,
    sourceRef: 'PR-1',
    isReversal: false,
    itemId: '00000000-0000-0000-0000-000000000003',
    itemName: 'Cement',
    baseUnitSymbol: 'kg',
    batchId: null,
    fromLocationId: '00000000-0000-0000-0000-000000000004',
    fromLocationCode: 'SUP',
    fromLocationName: 'Supplier',
    fromWarehouseId: '00000000-0000-0000-0000-000000000005',
    fromWarehouseName: 'Supplier',
    fromWarehouseType: 'virtual',
    toLocationId: '00000000-0000-0000-0000-000000000006',
    toLocationCode: 'MAIN',
    toLocationName: 'Main bin',
    toWarehouseId: '00000000-0000-0000-0000-000000000007',
    toWarehouseName: 'Main warehouse',
    toWarehouseType: 'physical',
    physicalWarehouseId: '00000000-0000-0000-0000-000000000007',
    physicalWarehouseName: 'Main warehouse',
    physicalLocationId: '00000000-0000-0000-0000-000000000006',
    physicalLocationCode: 'MAIN',
    physicalLocationName: 'Main bin',
    direction: 'IN',
    quantity: '10',
    ...overrides,
  };
}

describe('getPhysicalMovementDisplay', () => {
  it('shows the physical warehouse for a purchase receipt, never the virtual supplier side', () => {
    const display = getPhysicalMovementDisplay(row({}));
    expect(display.warehouseName).toBe('Main warehouse');
    expect(display.locationLabel).toBe('Main bin · MAIN');
    expect(display.direction).toBe('IN');
  });

  it('shows the physical warehouse for a sale (OUT), never the virtual customer side', () => {
    const display = getPhysicalMovementDisplay(
      row({
        type: 'sale',
        direction: 'OUT',
        fromWarehouseType: 'physical',
        fromWarehouseName: 'Main warehouse',
        fromLocationName: 'Main bin',
        fromLocationCode: 'MAIN',
        toWarehouseType: 'virtual',
        toWarehouseName: 'Customer',
        physicalWarehouseName: 'Main warehouse',
        physicalLocationName: 'Main bin',
        physicalLocationCode: 'MAIN',
      }),
    );
    expect(display.warehouseName).toBe('Main warehouse');
    expect(display.direction).toBe('OUT');
  });

  it('derives the physical side from warehouse types when the server sends no physical fields', () => {
    const display = getPhysicalMovementDisplay(
      row({
        direction: undefined,
        physicalWarehouseName: null,
        physicalLocationName: null,
        physicalLocationCode: null,
      }),
    );
    expect(display.warehouseName).toBe('Main warehouse');
    expect(display.direction).toBe('IN');
  });

  it('never returns a virtual warehouse name when no side is physical', () => {
    const display = getPhysicalMovementDisplay(
      row({
        direction: 'IN',
        toWarehouseType: 'virtual',
        toWarehouseName: 'Transit',
        physicalWarehouseName: null,
        physicalLocationName: null,
        physicalLocationCode: null,
      }),
    );
    expect(display.warehouseName).toBeNull();
    expect(display.locationLabel).toBeNull();
  });
});

describe('formatMovementQuantity', () => {
  it('prefixes IN with + and OUT with - without coercing to Number', () => {
    expect(formatMovementQuantity(row({ quantity: '12.5' }))).toBe('+12.5');
    expect(
      formatMovementQuantity(row({ direction: 'OUT', quantity: '12.5' })),
    ).toBe('-12.5');
  });
});
