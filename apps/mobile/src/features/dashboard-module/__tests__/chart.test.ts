/**
 * Chart shaping tests. Pure logic only (`lib/chart.ts` imports only a
 * type from `dashboard-api`, so these run without `EXPO_PUBLIC_API_URL`).
 * Fixtures copy the shape the server emits (`dashboard.chart.ts`):
 * monthly `YYYY-MM` points, minor-unit strings, at most 12 buckets.
 */
import { describe, expect, it } from 'vitest';
import type { ChartData } from '../dashboard-api';
import {
  pickSeries,
  planChartSections,
  shapeMonthlyBars,
  type ChartFormatters,
} from '../lib/chart';

const formatters: ChartFormatters = {
  formatMoney: (v) => `EGP ${v}`,
  formatMonthShort: (m) => m.slice(5),
  formatMonthLong: (m) => m,
};

const labels = new Map([
  ['income', 'Income'],
  ['expenses', 'Expenses'],
  ['sales', 'Sales'],
  ['purchases', 'Purchases'],
] as const);

function chart(
  series: ChartData['series'],
  truncated = false,
): ChartData {
  return { currency: 'EGP', truncated, series };
}

function series(
  key: ChartData['series'][number]['key'],
  points: Array<[string, string]>,
): ChartData['series'][number] {
  return {
    key,
    basis: key === 'sales' || key === 'purchases' ? 'documents' : 'ledger',
    points: points.map(([month, value]) => ({ month, value })),
    otherCurrencyCount: 0,
  };
}

describe('pickSeries', () => {
  it('returns the requested series in order and skips absent keys', () => {
    const c = chart([
      series('sales', [['2026-11', '100']]),
      series('purchases', [['2026-11', '50']]),
    ]);
    expect(pickSeries(c, ['income', 'sales']).map((s) => s.key)).toEqual([
      'sales',
    ]);
    expect(pickSeries(c, ['purchases', 'sales']).map((s) => s.key)).toEqual([
      'purchases',
      'sales',
    ]);
  });
});

describe('shapeMonthlyBars', () => {
  it('scales heights to the max and keeps exact formatted values', () => {
    const shaped = shapeMonthlyBars(
      [series('sales', [['2026-10', '5000'], ['2026-11', '10000']])],
      labels,
      formatters,
      false,
    );
    expect(shaped.isEmpty).toBe(false);
    expect(shaped.truncated).toBe(false);
    expect(shaped.months.map((m) => m.month)).toEqual(['2026-10', '2026-11']);
    expect(shaped.months[0]!.values[0]).toEqual({
      key: 'sales',
      label: 'Sales',
      formattedValue: 'EGP 5000',
      heightPct: 50,
    });
    expect(shaped.months[1]!.values[0]!.heightPct).toBe(100);
    expect(shaped.legend).toEqual([
      { key: 'sales', label: 'Sales', swatchClassName: 'bg-chart-1' },
    ]);
  });

  it('gives a tiny positive bar a minimum visible height and zero none', () => {
    const shaped = shapeMonthlyBars(
      [
        series('sales', [
          ['2026-10', '1'],
          ['2026-11', '100000'],
          ['2026-12', '0'],
        ]),
      ],
      labels,
      formatters,
      false,
    );
    expect(shaped.months[0]!.values[0]!.heightPct).toBe(3);
    expect(shaped.months[2]!.values[0]!.heightPct).toBe(0);
  });

  it('clamps negative values to zero height but keeps their formatted value', () => {
    const shaped = shapeMonthlyBars(
      [series('income', [['2026-11', '-500']])],
      labels,
      formatters,
      false,
    );
    expect(shaped.months[0]!.values[0]!.heightPct).toBe(0);
    expect(shaped.months[0]!.values[0]!.formattedValue).toBe('EGP -500');
    expect(shaped.isEmpty).toBe(true);
  });

  it('is empty when there are no months or every point is zero', () => {
    expect(
      shapeMonthlyBars([], labels, formatters, false).isEmpty,
    ).toBe(true);
    expect(
      shapeMonthlyBars(
        [series('sales', [['2026-11', '0']])],
        labels,
        formatters,
        false,
      ).isEmpty,
    ).toBe(true);
  });

  it('groups two series on shared months and passes truncation through', () => {
    const shaped = shapeMonthlyBars(
      [
        series('income', [['2026-11', '8000']]),
        series('expenses', [['2026-11', '4000']]),
      ],
      labels,
      formatters,
      true,
    );
    expect(shaped.months[0]!.values.map((v) => v.heightPct)).toEqual([
      100, 50,
    ]);
    expect(shaped.truncated).toBe(true);
    expect(shaped.legend.map((l) => l.swatchClassName)).toEqual([
      'bg-chart-1',
      'bg-chart-2',
    ]);
  });

  it('reads a missing month in the second series as zero, never invented', () => {
    const shaped = shapeMonthlyBars(
      [
        series('income', [
          ['2026-10', '100'],
          ['2026-11', '200'],
        ]),
        series('expenses', [['2026-10', '50']]),
      ],
      labels,
      formatters,
      false,
    );
    expect(shaped.months[1]!.values[1]).toEqual({
      key: 'expenses',
      label: 'Expenses',
      formattedValue: 'EGP 0',
      heightPct: 0,
    });
  });

  it('formats huge minor-unit values without Number coercion of the amount', () => {
    const shaped = shapeMonthlyBars(
      [series('sales', [['2026-11', '9007199254740993']])],
      labels,
      formatters,
      false,
    );
    expect(shaped.months[0]!.values[0]!.formattedValue).toBe(
      'EGP 9007199254740993',
    );
    expect(shaped.months[0]!.values[0]!.heightPct).toBe(100);
  });
});

describe('planChartSections', () => {
  it('plans a sales chart for the documents basis', () => {
    const c = chart([
      series('sales', [['2026-11', '100']]),
      series('purchases', [['2026-11', '50']]),
    ]);
    expect(planChartSections(c)).toEqual([
      { id: 'sales', seriesKeys: ['sales'] },
      { id: 'purchases', seriesKeys: ['purchases'] },
    ]);
  });

  it('plans one grouped chart for the ledger pair, never a sales chart', () => {
    const c = chart([
      series('income', [['2026-11', '100']]),
      series('expenses', [['2026-11', '50']]),
    ]);
    expect(planChartSections(c)).toEqual([
      { id: 'income-expenses', seriesKeys: ['income', 'expenses'] },
    ]);
  });

  it('plans a purchases chart alone for a vendor-only caller', () => {
    const c = chart([series('purchases', [['2026-11', '50']])]);
    expect(planChartSections(c)).toEqual([
      { id: 'purchases', seriesKeys: ['purchases'] },
    ]);
  });

  it('plans nothing when no chartable series is present', () => {
    expect(planChartSections(chart([]))).toEqual([]);
  });
});
