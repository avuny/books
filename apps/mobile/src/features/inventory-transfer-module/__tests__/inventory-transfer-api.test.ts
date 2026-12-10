import { describe, expect, it } from 'vitest';
import {
  buildTransferListQuery,
  normalizeTransfer,
  normalizeTransferList,
  validateCreateTransfer,
} from '../inventory-transfer-api';

/** Payloads are copied from the shapes the server handlers emit
 * (`apps/server/src/api/modules/inventory-transfer/`) and the contracts
 * schemas. No response fields are invented. */

const SOURCE_WAREHOUSE = '10000000-0000-4000-8000-000000000007';
const DEST_WAREHOUSE = '10000000-0000-4000-8000-000000000015';
const ITEM_ID = '10000000-0000-4000-8000-000000000003';
const SOURCE_LOCATION = '10000000-0000-4000-8000-000000000006';
const DEST_LOCATION = '10000000-0000-4000-8000-000000000016';
const UNIT_ID = '10000000-0000-4000-8000-000000000013';

const listItem = {
  id: '10000000-0000-4000-8000-000000000001',
  number: 'TRF-0001',
  referenceNumber: null,
  date: '2026-12-01',
  sourceWarehouseId: SOURCE_WAREHOUSE,
  sourceWarehouseName: 'Main warehouse',
  destinationWarehouseId: DEST_WAREHOUSE,
  destinationWarehouseName: 'Branch warehouse',
  status: 'DRAFT',
  lineCount: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('inventory-transfer response normalization', () => {
  it('accepts a valid list envelope', () => {
    const response = normalizeTransferList({
      success: true,
      data: { items: [listItem], page: 1, pageSize: 20, total: 1 },
    });
    expect(response.total).toBe(1);
    expect(response.items[0]?.number).toBe('TRF-0001');
  });

  it('rejects an envelope without success:true', () => {
    expect(() =>
      normalizeTransferList({
        success: false,
        data: { items: [], page: 1, pageSize: 20, total: 0 },
      }),
    ).toThrow();
  });

  it('accepts a single transfer envelope with lines and allocations', () => {
    const transfer = normalizeTransfer({
      success: true,
      data: {
        ...listItem,
        description: null,
        dispatchedAt: null,
        dispatchedBy: null,
        dispatchStockMovementId: null,
        createdBy: null,
        lines: [
          {
            id: '10000000-0000-4000-8000-000000000017',
            transferId: '10000000-0000-4000-8000-000000000001',
            lineNo: 1,
            itemId: ITEM_ID,
            itemName: 'Cement',
            sourceLocationId: SOURCE_LOCATION,
            destinationLocationId: DEST_LOCATION,
            unitId: UNIT_ID,
            baseUnitId: UNIT_ID,
            requestedQty: '10',
            requestedBaseQty: '10',
            dispatchedBaseQty: '0',
            notes: null,
            allocations: [],
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        events: [],
      },
    });
    expect(transfer.lines[0]?.requestedBaseQty).toBe('10');
    expect(transfer.status).toBe('DRAFT');
  });
});

describe('buildTransferListQuery', () => {
  it('sends only set params', () => {
    expect(
      buildTransferListQuery({
        page: 1,
        pageSize: 20,
        status: 'IN_TRANSIT',
        search: 'TRF',
      }),
    ).toBe('page=1&pageSize=20&status=IN_TRANSIT&search=TRF');
    expect(
      buildTransferListQuery({ page: 2, pageSize: 20, status: 'all', search: '' }),
    ).toBe('page=2&pageSize=20');
  });
});

describe('validateCreateTransfer', () => {
  it('accepts a minimal valid draft', () => {
    const result = validateCreateTransfer({
      date: '2026-12-01',
      sourceWarehouseId: SOURCE_WAREHOUSE,
      destinationWarehouseId: DEST_WAREHOUSE,
      lines: [
        {
          itemId: ITEM_ID,
          sourceLocationId: SOURCE_LOCATION,
          destinationLocationId: DEST_LOCATION,
          unitId: UNIT_ID,
          quantity: '10',
        },
      ],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects an empty lines array', () => {
    const result = validateCreateTransfer({
      date: '2026-12-01',
      sourceWarehouseId: SOURCE_WAREHOUSE,
      destinationWarehouseId: DEST_WAREHOUSE,
      lines: [],
    });
    expect(result.ok).toBe(false);
  });
});
