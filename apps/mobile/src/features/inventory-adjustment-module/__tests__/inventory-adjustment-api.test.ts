import { describe, expect, it } from 'vitest';
import {
  buildAdjustmentListQuery,
  normalizeAdjustment,
  normalizeAdjustmentList,
  normalizeAdjustmentReasons,
  normalizeStockSnapshot,
  validateCreateAdjustment,
} from '../inventory-adjustment-api';

/** Payloads are copied from the shapes the server handlers emit
 * (`apps/server/src/api/modules/inventory-adjustment/`) and the contracts
 * schemas. No response fields are invented. */

const WAREHOUSE_ID = '10000000-0000-4000-8000-000000000007';
const REASON_ID = '10000000-0000-4000-8000-000000000012';
const ITEM_ID = '10000000-0000-4000-8000-000000000003';
const LOCATION_ID = '10000000-0000-4000-8000-000000000006';
const UNIT_ID = '10000000-0000-4000-8000-000000000013';

const listItem = {
  id: '10000000-0000-4000-8000-000000000001',
  number: 'ADJ-0001',
  referenceNumber: null,
  date: '2026-12-01',
  warehouseId: WAREHOUSE_ID,
  warehouseName: 'Main warehouse',
  reasonId: REASON_ID,
  reasonName: 'Count surplus',
  status: 'DRAFT',
  lineCount: 1,
  createdBy: null,
  confirmedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('inventory-adjustment response normalization', () => {
  it('accepts a valid list envelope', () => {
    const response = normalizeAdjustmentList({
      success: true,
      data: { items: [listItem], page: 1, pageSize: 20, total: 1 },
    });
    expect(response.total).toBe(1);
    expect(response.items[0]?.number).toBe('ADJ-0001');
  });

  it('rejects an envelope without success:true', () => {
    expect(() =>
      normalizeAdjustmentList({
        success: false,
        data: { items: [], page: 1, pageSize: 20, total: 0 },
      }),
    ).toThrow();
  });

  it('accepts a single adjustment envelope with lines', () => {
    const adjustment = normalizeAdjustment({
      success: true,
      data: {
        ...listItem,
        reasonCode: 'COUNT_SURPLUS',
        description: null,
        confirmedBy: null,
        confirmedByName: null,
        stockMovementId: null,
        journalEntryId: null,
        journalEntryNumber: null,
        lines: [
          {
            id: '10000000-0000-4000-8000-000000000014',
            adjustmentId: '10000000-0000-4000-8000-000000000001',
            lineNo: 1,
            itemId: ITEM_ID,
            itemName: 'Cement',
            locationId: LOCATION_ID,
            locationName: 'Main bin',
            unitId: UNIT_ID,
            unitName: 'Kilogram',
            baseUnitId: UNIT_ID,
            batchId: null,
            countedQuantity: '11',
            systemQuantityBase: '10',
            countedQuantityBase: '11',
            quantityDeltaBase: '1',
            snapshotToken: 'tok-1',
            notes: null,
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
      },
    });
    expect(adjustment.lines[0]?.quantityDeltaBase).toBe('1');
  });

  it('accepts a reasons envelope', () => {
    const reasons = normalizeAdjustmentReasons({
      success: true,
      data: {
        items: [
          {
            id: REASON_ID,
            code: 'COUNT_SURPLUS',
            name: 'Count surplus',
            direction: 'INCREASE',
            isSystem: true,
            isActive: true,
            sortOrder: 1,
          },
        ],
      },
    });
    expect(reasons[0]?.direction).toBe('INCREASE');
  });

  it('accepts a stock snapshot envelope', () => {
    const snapshot = normalizeStockSnapshot({
      success: true,
      data: {
        itemId: ITEM_ID,
        locationId: LOCATION_ID,
        batchId: null,
        baseUnitId: UNIT_ID,
        selectedUnitId: UNIT_ID,
        conversionFactor: '1',
        systemQuantityBase: '10',
        systemQuantitySelectedUnit: '10',
        snapshotToken: 'tok-1',
        proposedUnitCost: '1250',
        batchRequired: false,
      },
    });
    expect(snapshot.systemQuantitySelectedUnit).toBe('10');
    expect(snapshot.proposedUnitCost).toBe('1250');
  });
});

describe('buildAdjustmentListQuery', () => {
  it('sends only set params', () => {
    expect(
      buildAdjustmentListQuery({
        page: 1,
        pageSize: 20,
        status: 'DRAFT',
        search: 'ADJ',
      }),
    ).toBe('page=1&pageSize=20&status=DRAFT&search=ADJ');
    expect(
      buildAdjustmentListQuery({ page: 2, pageSize: 20, status: 'all', search: '' }),
    ).toBe('page=2&pageSize=20');
  });
});

describe('validateCreateAdjustment', () => {
  it('accepts a minimal valid draft', () => {
    const result = validateCreateAdjustment({
      date: '2026-12-01',
      warehouseId: WAREHOUSE_ID,
      reasonId: REASON_ID,
      lines: [
        {
          itemId: ITEM_ID,
          locationId: LOCATION_ID,
          unitId: UNIT_ID,
          countedQuantity: '11',
        },
      ],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects an empty lines array', () => {
    const result = validateCreateAdjustment({
      date: '2026-12-01',
      warehouseId: WAREHOUSE_ID,
      reasonId: REASON_ID,
      lines: [],
    });
    expect(result.ok).toBe(false);
  });
});
