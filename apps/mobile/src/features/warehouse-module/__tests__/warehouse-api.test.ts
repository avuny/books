import { describe, expect, it } from 'vitest';
import {
  buildWarehouseListQuery,
  normalizeWarehouse,
  normalizeWarehouseList,
  normalizeWarehouseLocationList,
  statusToIsActive,
} from '../warehouse-api';

/** Payloads are copied from the shapes the server handlers emit
 * (`apps/server/src/api/modules/warehouse/`,
 * `apps/server/src/api/modules/warehouse-location/`) and the contracts
 * schemas. No response fields are invented. */

const warehouseListItem = {
  id: '10000000-0000-4000-8000-000000000007',
  code: 'WH-01',
  name: 'Main warehouse',
  type: 'physical',
  isDefault: true,
  isSystem: false,
  isActive: true,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

describe('warehouse response normalization', () => {
  it('accepts a valid list envelope', () => {
    const response = normalizeWarehouseList({
      success: true,
      data: { items: [warehouseListItem], page: 1, pageSize: 20, total: 1 },
    });
    expect(response.total).toBe(1);
    expect(response.items[0]?.code).toBe('WH-01');
  });

  it('rejects an envelope without success:true', () => {
    expect(() =>
      normalizeWarehouseList({
        success: false,
        data: { items: [], page: 1, pageSize: 20, total: 0 },
      }),
    ).toThrow();
  });

  it('accepts a single warehouse envelope', () => {
    const warehouse = normalizeWarehouse({
      success: true,
      data: {
        ...warehouseListItem,
        description: null,
        addressLine: '1 Industrial Rd',
        city: 'Cairo',
        region: null,
        postalCode: null,
        countryCode: 'EG',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    });
    expect(warehouse.city).toBe('Cairo');
  });

  it('accepts a location list envelope', () => {
    const response = normalizeWarehouseLocationList({
      success: true,
      data: {
        items: [
          {
            id: '10000000-0000-4000-8000-000000000006',
            warehouseId: '10000000-0000-4000-8000-000000000007',
            parentId: null,
            code: 'MAIN',
            fullCode: 'WH-01/MAIN',
            name: 'Main bin',
            type: 'bin',
            purpose: 'storage',
            treeDepth: 1,
            barcode: null,
            sortOrder: 0,
            isStockable: true,
            isPickable: true,
            isReceivable: true,
            isActive: true,
            isBlocked: false,
            effectiveIsBlocked: false,
            updatedAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
    });
    expect(response.items[0]?.fullCode).toBe('WH-01/MAIN');
  });
});

describe('statusToIsActive', () => {
  it('maps all/active/inactive to the query strings the server expects', () => {
    expect(statusToIsActive('all')).toBeUndefined();
    expect(statusToIsActive('active')).toBe('true');
    expect(statusToIsActive('inactive')).toBe('false');
  });
});

describe('buildWarehouseListQuery', () => {
  it('sends only set params', () => {
    expect(
      buildWarehouseListQuery({
        page: 1,
        pageSize: 20,
        status: 'active',
        type: 'physical',
        search: 'main',
      }),
    ).toBe('page=1&pageSize=20&isActive=true&type=physical&search=main');
    expect(
      buildWarehouseListQuery({
        page: 2,
        pageSize: 20,
        status: 'all',
        type: 'all',
        search: '',
      }),
    ).toBe('page=2&pageSize=20');
  });
});
