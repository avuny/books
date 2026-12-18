import { describe, expect, it } from 'vitest';
import {
  buildItemListQuery,
  normalizeItemCategoryList,
  normalizeItemList,
  normalizeItemResponse,
  normalizeOptionList,
  statusToIsActive,
  validateCreateItem,
} from '../item-api';

/** Payloads are copied from the shapes the server handlers emit
 * (`apps/server/src/api/modules/item/`) and the contracts schemas.
 * No response fields are invented. */

const listItem = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Royal Cement',
  sku: 'CEM-50',
  barcode: null,
  categoryId: '10000000-0000-4000-8000-000000000002',
  categoryName: 'Building materials',
  baseUnit: {
    id: '10000000-0000-4000-8000-000000000003',
    orgId: null,
    name: 'Kilogram',
    symbol: 'kg',
    type: 'weight',
    isActive: true,
    isSystem: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  isInventoryTracked: true,
  isBatchTracked: false,
  isExpiryTracked: false,
  isActive: true,
  availableQuantity: '120',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('item response normalization', () => {
  it('accepts a valid list envelope', () => {
    const response = normalizeItemList({
      success: true,
      data: { items: [listItem], page: 1, pageSize: 20, total: 1 },
    });
    expect(response.total).toBe(1);
    expect(response.items[0]?.name).toBe('Royal Cement');
    expect(response.items[0]?.availableQuantity).toBe('120');
  });

  it('rejects an envelope without success:true', () => {
    expect(() =>
      normalizeItemList({
        success: false,
        data: { items: [], page: 1, pageSize: 20, total: 0 },
      }),
    ).toThrow();
  });

  it('normalises a single item, keeping nulls null', () => {
    const item = normalizeItemResponse({
      success: true,
      data: {
        ...listItem,
        orgId: '10000000-0000-4000-8000-000000000009',
        description: null,
        unitMode: 'collection',
        unitCollectionId: '10000000-0000-4000-8000-000000000008',
        canAssembled: false,
        isReturnable: true,
        inventoryValuationMethod: 'fifo',
        allowNegativeStock: false,
        reorderPoint: null,
        costPrice: '12.50',
        sellingPrice: '15.00',
        unitPrices: [],
      },
    });
    expect(item.description).toBeNull();
    expect(item.costPrice).toBe('12.50');
  });

  it('accepts a category list envelope', () => {
    const response = normalizeItemCategoryList({
      success: true,
      data: {
        items: [
          {
            id: '10000000-0000-4000-8000-000000000002',
            orgId: '10000000-0000-4000-8000-000000000009',
            name: 'Building materials',
            parentId: null,
            description: null,
            isActive: true,
            childCount: 0,
            itemCount: 1,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 50,
        total: 1,
      },
    });
    expect(response.items[0]?.name).toBe('Building materials');
  });

  it('accepts an option list envelope', () => {
    const options = normalizeOptionList({
      success: true,
      data: {
        items: [{ id: '10000000-0000-4000-8000-000000000003', name: 'Kilogram' }],
        nextCursor: null,
      },
    });
    expect(options).toEqual([
      { id: '10000000-0000-4000-8000-000000000003', name: 'Kilogram' },
    ]);
  });
});

describe('statusToIsActive', () => {
  it('maps all/active/inactive to the query strings the server expects', () => {
    expect(statusToIsActive('all')).toBeUndefined();
    expect(statusToIsActive('active')).toBe('true');
    expect(statusToIsActive('inactive')).toBe('false');
  });
});

describe('buildItemListQuery', () => {
  it('sends only set params', () => {
    expect(
      buildItemListQuery({ page: 1, pageSize: 20, status: 'active', search: 'cem' }),
    ).toBe('page=1&pageSize=20&isActive=true&search=cem');
    expect(
      buildItemListQuery({ page: 2, pageSize: 20, status: 'all', search: '' }),
    ).toBe('page=2&pageSize=20');
  });
});

describe('validateCreateItem', () => {
  const categoryId = '10000000-0000-4000-8000-000000000002';
  const baseUnitId = '10000000-0000-4000-8000-000000000003';

  it('accepts a minimal valid payload and applies schema defaults', () => {
    const result = validateCreateItem({ name: 'Cement', categoryId, baseUnitId });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.isReturnable).toBe(true);
      expect(result.data.isInventoryTracked).toBe(true);
      expect(result.data.inventoryValuationMethod).toBe('fifo');
    }
  });

  it('rejects a missing category and a missing unit', () => {
    const missingCategory = validateCreateItem({
      name: 'Cement',
      baseUnitId,
    });
    expect(missingCategory.ok).toBe(false);
    if (!missingCategory.ok) {
      expect(missingCategory.issues.map((i) => i.path[0])).toContain('categoryId');
    }
    // With the category present, the "exactly one of baseUnitId /
    // unitCollectionId" refine reports on baseUnitId.
    const missingUnit = validateCreateItem({ name: 'Cement', categoryId });
    expect(missingUnit.ok).toBe(false);
    if (!missingUnit.ok) {
      expect(missingUnit.issues.map((i) => i.path[0])).toContain('baseUnitId');
    }
  });

  it('rejects expiry tracking without batch tracking (contracts refine)', () => {
    const result = validateCreateItem({
      name: 'Cement',
      categoryId,
      baseUnitId,
      isExpiryTracked: true,
    });
    expect(result.ok).toBe(false);
  });
});
