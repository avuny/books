import { describe, expect, it } from 'vitest';
import { groupBalancesByLocation, sumDecimalStrings } from './stock-snapshot';

describe('sumDecimalStrings', () => {
  it('adds decimal strings exactly, without Number coercion', () => {
    expect(sumDecimalStrings(['12.5', '0.25'])).toBe('12.75');
    expect(sumDecimalStrings(['0.1', '0.2'])).toBe('0.3');
    expect(sumDecimalStrings(['100', '25'])).toBe('125');
    expect(sumDecimalStrings([])).toBe('0');
  });

  it('keeps large quantities exact', () => {
    expect(sumDecimalStrings(['9007199254740993', '1'])).toBe('9007199254740994');
  });
});

describe('groupBalancesByLocation', () => {
  it('groups rows by location with distinct item counts and exact totals', () => {
    const rows = [
      {
        warehouseId: '10000000-0000-4000-8000-000000000007',
        locationId: '10000000-0000-4000-8000-000000000006',
        locationName: 'Main bin',
        locationCode: 'MAIN',
        itemId: '10000000-0000-4000-8000-000000000003',
        batchId: null,
        quantity: '10.5',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        warehouseId: '10000000-0000-4000-8000-000000000007',
        locationId: '10000000-0000-4000-8000-000000000006',
        locationName: 'Main bin',
        locationCode: 'MAIN',
        itemId: '10000000-0000-4000-8000-000000000003',
        batchId: '10000000-0000-4000-8000-000000000010',
        quantity: '2',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        warehouseId: '10000000-0000-4000-8000-000000000007',
        locationId: '10000000-0000-4000-8000-000000000006',
        locationName: 'Main bin',
        locationCode: 'MAIN',
        itemId: '10000000-0000-4000-8000-000000000011',
        batchId: null,
        quantity: '1.25',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];
    const summaries = groupBalancesByLocation(rows);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.itemCount).toBe(2);
    expect(summaries[0]?.totalQuantity).toBe('13.75');
    expect(summaries[0]?.locationName).toBe('Main bin');
  });
});
