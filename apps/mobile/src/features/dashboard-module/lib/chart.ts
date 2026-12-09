/**
 * Dashboard chart shaping — pure logic (RN-free, no network, no `Intl`
 * money formatting here: the caller passes formatters, so this file
 * stays free of the API client and unit-tests without
 * `EXPO_PUBLIC_API_URL`, like `lib/home.ts`).
 *
 * Data source — the ONLY time series the dashboard backend returns
 * (`main_chart`, `apps/server/src/api/modules/dashboard/dashboard.chart.ts`):
 * - `series[].points` are monthly buckets (`YYYY-MM`), at most 12
 *   (`CHART_MAX_MONTHS`), `truncated` when the range held more.
 * - With `read:accounting` the pair is income/expenses on the `ledger`
 *   basis; otherwise the pair is sales/purchases on the `documents`
 *   basis (POSTED documents, ex tax). The two bases are NEVER mixed in
 *   one response, so a sales series is absent for accounting callers
 *   and an income series is absent for everyone else.
 * - There is NO daily series, NO cash-flow time series: `cash_on_hand`
 *   is one point-in-time KPI total and `cash_breakdown` is a snapshot
 *   by account. Income-vs-expenses is accrual P&L, not cash flow —
 *   do not label it as such. See `apps/mobile/TODO.md` (Phase 4A gaps).
 *
 * Heights use Number for drawing only (a bar needs a ratio, not an
 * exact amount), mirroring the web chart card; every number a person
 * reads comes from the caller's exact minor-unit formatter.
 */
import type { ChartData } from '../dashboard-api';

export type ChartSeriesKey = ChartData['series'][number]['key'];

export interface ChartFormatters {
  /** Exact minor-unit money, e.g. `formatDashboardMoney(v, currency, locale)`. */
  formatMoney: (minorValue: string) => string;
  /** Short month label for a `YYYY-MM` bucket, e.g. `Jan`. */
  formatMonthShort: (month: string) => string;
  /** Full month label for a `YYYY-MM` bucket, e.g. `January 2026`. */
  formatMonthLong: (month: string) => string;
}

export interface ChartBarValue {
  key: ChartSeriesKey;
  /** Already-translated series label. */
  label: string;
  /** Exact formatted amount (what the reader sees). */
  formattedValue: string;
  /** Bar height in percent of the chart max. Drawing only. */
  heightPct: number;
}

export interface ChartMonth {
  /** Raw `YYYY-MM` bucket, the stable key. */
  month: string;
  monthLabel: string;
  monthTitle: string;
  values: ChartBarValue[];
}

export interface ChartLegendItem {
  key: ChartSeriesKey;
  label: string;
  /** Semantic swatch class, e.g. `bg-chart-1`. */
  swatchClassName: string;
}

export interface ShapedChart {
  months: ChartMonth[];
  legend: ChartLegendItem[];
  /** True when there is nothing to draw (no months, or every point zero). */
  isEmpty: boolean;
  truncated: boolean;
}

/** Series order inside a chart: the first series takes the first swatch. */
const SWATCH_CLASS_NAMES = ['bg-chart-1', 'bg-chart-2'] as const;

/**
 * The series of `chart`, in the requested order, skipping keys the
 * server did not return for this caller (permission / module gating).
 */
export function pickSeries(
  chart: ChartData,
  keys: readonly ChartSeriesKey[],
): Array<ChartData['series'][number]> {
  return keys.flatMap((key) => {
    const found = chart.series.find((s) => s.key === key);
    return found ? [found] : [];
  });
}

/** Non-negative BigInt magnitude of a minor-unit value; negatives draw as zero. */
function magnitude(value: string): bigint {
  const v = BigInt(value);
  return v > 0n ? v : 0n;
}

/**
 * Shape one chart (one or two series sharing the same monthly buckets)
 * into drawable months. Months come from the first series' points; a
 * second series is looked up by month, missing months read as `"0"`
 * (the server emits one point per bucket per series, so this is only a
 * defensive fallback, never invented data).
 */
export function shapeMonthlyBars(
  series: ReadonlyArray<ChartData['series'][number]>,
  labels: ReadonlyMap<ChartSeriesKey, string>,
  formatters: ChartFormatters,
  truncated: boolean,
): ShapedChart {
  const first = series[0];
  if (!first) return { months: [], legend: [], isEmpty: true, truncated };
  const byMonth = series.map(
    (s) => new Map(s.points.map((p) => [p.month, p.value])),
  );
  const max = series.reduce(
    (acc, s) =>
      s.points.reduce(
        (inner, p) => {
          const m = magnitude(p.value);
          return m > inner ? m : inner;
        },
        acc,
      ),
    0n,
  );
  const months: ChartMonth[] = first.points.map((point) => ({
    month: point.month,
    monthLabel: formatters.formatMonthShort(point.month),
    monthTitle: formatters.formatMonthLong(point.month),
    values: series.map((s, si) => {
      const value = byMonth[si]!.get(point.month) ?? '0';
      const mag = magnitude(value);
      const heightPct =
        max === 0n
          ? 0
          : mag === 0n
            ? 0
            : Math.max(3, Number((mag * 10000n) / max) / 100);
      return {
        key: s.key,
        label: labels.get(s.key) ?? s.key,
        formattedValue: formatters.formatMoney(value),
        heightPct,
      };
    }),
  }));
  const isEmpty =
    months.length === 0 ||
    months.every((m) => m.values.every((v) => v.heightPct === 0));
  return {
    months,
    legend: series.map((s, i) => ({
      key: s.key,
      label: labels.get(s.key) ?? s.key,
      swatchClassName:
        SWATCH_CLASS_NAMES[i % SWATCH_CLASS_NAMES.length]!,
    })),
    isEmpty,
    truncated,
  };
}

/* ------------------------- chart section picking ------------------------ */

export type ChartSectionId = 'sales' | 'purchases' | 'income-expenses';

export interface ChartSectionPlan {
  id: ChartSectionId;
  seriesKeys: readonly ChartSeriesKey[];
}

/**
 * Which charts a `main_chart` payload can honestly support, in display
 * order. A single-series chart per documents series present (sales,
 * purchases); one grouped chart when the ledger pair is present. A
 * caller with only `read:vendor-bill` gets a purchases chart, not an
 * empty screen; a caller with `read:accounting` gets no sales chart —
 * the server never returns a sales series alongside the ledger pair
 * (TODO.md Phase 4A gap 2).
 */
export function planChartSections(chart: ChartData): ChartSectionPlan[] {
  const plans: ChartSectionPlan[] = [];
  if (chart.series.some((s) => s.key === 'sales')) {
    plans.push({ id: 'sales', seriesKeys: ['sales'] });
  }
  if (chart.series.some((s) => s.key === 'purchases')) {
    plans.push({ id: 'purchases', seriesKeys: ['purchases'] });
  }
  if (
    chart.series.some((s) => s.key === 'income') &&
    chart.series.some((s) => s.key === 'expenses')
  ) {
    plans.push({ id: 'income-expenses', seriesKeys: ['income', 'expenses'] });
  }
  return plans;
}
