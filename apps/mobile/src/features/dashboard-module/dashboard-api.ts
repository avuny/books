/**
 * Dashboard API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors apps/web/src/features/dashboard-module/dashboard-api.ts.
 *
 * Differences from web (deliberate, not drift):
 * - Web uses the Orval-generated client, which unwraps the response body for
 *   it; `normalizeDashboardLayout`/`normalizeDashboardWidget` there parse the
 *   payload directly. Mobile's `apiClient.get` returns the raw JSON body, so
 *   the mobile normalisers validate the `{ success: true, data }` envelope
 *   the server actually sends (see `resultToResponse` in
 *   `packages/utils/src/response.ts`) and return the payload.
 * - Per-widget `data` is loosely typed in contracts
 *   (`DashboardWidgetResponseSchema.data` is
 *   `z.record(z.string(), z.unknown())`, AUDIT.md gap 6), so each widget
 *   has its own normaliser below, ported verbatim from the web normaliser
 *   logic in `apps/web/src/features/dashboard-module/lib/` (dashboard-kpi.ts,
 *   dashboard-widgets.ts, dashboard-format.ts) and the server handlers in
 *   `apps/server/src/api/modules/dashboard/dashboard.{money,documents,aging,
 *   attention,activity,chart,stock}.ts`. A value that does not parse is an
 *   error (the normaliser returns `null`), never a plausible zero. No field
 *   names are invented here: every field comes from one of those sources.
 *
 * Endpoints (verified against the server routes on this branch):
 * - GET /dashboard/organizations/{orgId}/layout
 * - GET /dashboard/organizations/{orgId}/widgets/{widgetId}?range=&from=&to=&compare=
 *   (`/dashboard` mount in `apps/server/src/api/routes.ts`; route paths in
 *   `apps/server/src/api/modules/dashboard/hono-routes/`).
 * The layout is permission-filtered server-side: the phone renders whatever
 * the server returns, and nothing more.
 */
import { useQuery } from '@tanstack/react-query';
import {
  DashboardLayoutSchema,
  DashboardWidgetResponseSchema,
  type DashboardLayout,
  type DashboardWidgetId,
  type DashboardWidgetResponse,
} from '@avuny/contracts/dashboard';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';
import type { DashboardRangeInput } from './types';

/* ------------------------- envelope normalisers ------------------------- */

const DashboardLayoutEnvelopeSchema = z.object({
  success: z.literal(true),
  data: DashboardLayoutSchema,
});

const DashboardWidgetEnvelopeSchema = z.object({
  success: z.literal(true),
  data: DashboardWidgetResponseSchema,
});

/** Reject a malformed layout envelope rather than rendering a wrong list. */
export const normalizeDashboardLayout = (data: unknown): DashboardLayout =>
  DashboardLayoutEnvelopeSchema.parse(data).data;

/** Reject a malformed widget envelope rather than rendering a wrong value. */
export const normalizeDashboardWidget = (
  data: unknown,
): DashboardWidgetResponse => DashboardWidgetEnvelopeSchema.parse(data).data;

/* ----------------- per-widget data shapes (ported from web) ----------------- */

/** Minor-unit money is an exact integer string. Never coerce it to Number. */
const minor = z.string().regex(/^-?\d+$/);
const bp = z.string().regex(/^-?\d+$/);
const count = z.number().int().nonnegative();

/** The shape every compared KPI widget shares. A value that does not parse is an error, never 0. */
export const KpiDataSchema = z.object({
  currency: z.string().length(3),
  value: minor,
  previous: minor.nullable(),
  changeBp: bp.nullable(),
  from: z.string().optional(),
  to: z.string().optional(),
  asOf: z.string().optional(),
  marginBp: bp.nullable().optional(),
  basis: z.enum(['net', 'gross']).optional(),
  otherCurrencyCount: z.number().int().nonnegative().optional(),
});
export type KpiData = z.infer<typeof KpiDataSchema>;

export const KPI_WIDGET_IDS = [
  'income',
  'expenses',
  'net_profit',
  'cash_on_hand',
  'sales',
  'purchases',
  'stock_value',
] as const;
export type KpiWidgetId = (typeof KPI_WIDGET_IDS)[number];

export const isKpiWidget = (id: string): id is KpiWidgetId =>
  (KPI_WIDGET_IDS as readonly string[]).includes(id);

export function parseKpi(data: unknown): KpiData | null {
  const r = KpiDataSchema.safeParse(data);
  return r.success ? r.data : null;
}

/** Up for income-like numbers is good, up for expenses and purchases is the opposite. */
export const HIGHER_IS_WORSE: ReadonlySet<string> = new Set([
  'expenses',
  'purchases',
  'stock_value',
]);

export function changeTone(
  id: string,
  changeBp: string | null,
): 'good' | 'bad' | 'neutral' {
  if (changeBp === null) return 'neutral';
  const v = BigInt(changeBp);
  if (v === 0n) return 'neutral';
  const up = v > 0n;
  return up === !HIGHER_IS_WORSE.has(id) ? 'good' : 'bad';
}

/** Chart values are exact strings. Numbers are made only for bar height, never for display. */
export const ChartDataSchema = z.object({
  currency: z.string().length(3),
  truncated: z.boolean().optional(),
  series: z.array(
    z.object({
      key: z.enum(['income', 'expenses', 'sales', 'purchases']),
      basis: z.enum(['ledger', 'documents']),
      points: z.array(z.object({ month: z.string(), value: minor })),
      otherCurrencyCount: count,
    }),
  ),
});
export type ChartData = z.infer<typeof ChartDataSchema>;

export const AGING_BUCKETS = [
  'CURRENT',
  'DAYS_1_30',
  'DAYS_31_60',
  'DAYS_61_90',
  'OVER_90',
] as const;
export const AgingDataSchema = z.object({
  currency: z.string().length(3),
  asOf: z.string(),
  buckets: z.object({
    CURRENT: minor,
    DAYS_1_30: minor,
    DAYS_31_60: minor,
    DAYS_61_90: minor,
    OVER_90: minor,
  }),
  total: minor,
  overdue: minor,
  partyCount: count,
  otherCurrencies: z.array(z.string()),
  otherCurrencyRows: count,
});
export type AgingData = z.infer<typeof AgingDataSchema>;

export const CashDataSchema = z.object({
  currency: z.string().length(3),
  asOf: z.string(),
  total: minor,
  accounts: z.array(
    z.object({
      key: z.string(),
      accountId: z.string(),
      code: z.string(),
      name: z.string(),
      balance: minor,
    }),
  ),
});
export type CashData = z.infer<typeof CashDataSchema>;

export const StockDataSchema = z.object({
  belowReorder: count,
  zeroOrNegative: count,
  lowest: z.array(
    z.object({
      itemId: z.string(),
      name: z.string(),
      sku: z.string().nullable().optional(),
      onHand: z.string(),
      reorderPoint: z.string().nullable().optional(),
    }),
  ),
});
export type StockData = z.infer<typeof StockDataSchema>;

export const AttentionDataSchema = z.object({
  rows: z.array(
    z.object({
      key: z.string(),
      count,
      amount: minor.optional(),
      currency: z.string().optional(),
    }),
  ),
});
export type AttentionData = z.infer<typeof AttentionDataSchema>;
export type AttentionRow = z.infer<typeof AttentionDataSchema>['rows'][number];

export const ActivityDataSchema = z.object({
  rows: z.array(
    z.object({
      type: z.string(),
      id: z.string(),
      number: z.string(),
      date: z.string(),
      amount: minor.nullable(),
      currency: z.string().nullable(),
      counterparty: z.string().nullable(),
      postedAt: z.string(),
    }),
  ),
});
export type ActivityData = z.infer<typeof ActivityDataSchema>;
/**
 * One recent-activity row: the last POSTED documents only
 * (`sales_invoice`, `vendor_bill`, `customer_payment`, `vendor_payment`,
 * `purchase_receipt`, `sales_delivery`). `amount`/`currency` are null for
 * documents that carry no money (receipts, deliveries); `counterparty` is
 * set only for sales invoices.
 */
export type RecentActivityRow = z.infer<
  typeof ActivityDataSchema
>['rows'][number];

export const parseWith = <T>(schema: z.ZodType<T>, data: unknown): T | null => {
  const r = schema.safeParse(data);
  return r.success ? r.data : null;
};

/** Share of `part` in `whole` in whole percent, exact BigInt math, for bar widths only. */
export function sharePercent(part: string, whole: string): number {
  const w = BigInt(whole);
  const p = BigInt(part);
  if (w <= 0n || p <= 0n) return 0;
  const v = Number((p * 10000n) / w) / 100;
  return Math.min(100, v);
}

/* ------------------------- per-widget normalisers ------------------------- */

/**
 * One normaliser per widget id. Each takes the loose `data` record of a
 * validated `DashboardWidgetResponse` and returns typed values, or `null`
 * when the payload does not match the shape the server handler emits.
 * KPI widgets share `parseKpi`; the rest use their own schema above.
 */
export const normalizeIncome = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizeExpenses = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizeNetProfit = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizeCashOnHand = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizeSales = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizePurchases = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizeStockValue = (data: unknown): KpiData | null =>
  parseKpi(data);
export const normalizeReceivables = (data: unknown): AgingData | null =>
  parseWith(AgingDataSchema, data);
export const normalizePayables = (data: unknown): AgingData | null =>
  parseWith(AgingDataSchema, data);
export const normalizeCashBreakdown = (data: unknown): CashData | null =>
  parseWith(CashDataSchema, data);
export const normalizeAttention = (data: unknown): AttentionData | null =>
  parseWith(AttentionDataSchema, data);
export const normalizeStockSnapshot = (data: unknown): StockData | null =>
  parseWith(StockDataSchema, data);
export const normalizeRecentActivity = (data: unknown): ActivityData | null =>
  parseWith(ActivityDataSchema, data);
export const normalizeMainChart = (data: unknown): ChartData | null =>
  parseWith(ChartDataSchema, data);

/** Normalised `data` for any widget id, or `null` for an unknown id or a malformed payload. */
export type DashboardWidgetData =
  | KpiData
  | AgingData
  | CashData
  | StockData
  | AttentionData
  | ActivityData
  | ChartData;

export function normalizeDashboardWidgetData(
  widgetId: DashboardWidgetId,
  data: unknown,
): DashboardWidgetData | null {
  switch (widgetId) {
    case 'income':
      return normalizeIncome(data);
    case 'expenses':
      return normalizeExpenses(data);
    case 'net_profit':
      return normalizeNetProfit(data);
    case 'cash_on_hand':
      return normalizeCashOnHand(data);
    case 'sales':
      return normalizeSales(data);
    case 'purchases':
      return normalizePurchases(data);
    case 'stock_value':
      return normalizeStockValue(data);
    case 'receivables':
      return normalizeReceivables(data);
    case 'payables':
      return normalizePayables(data);
    case 'cash_breakdown':
      return normalizeCashBreakdown(data);
    case 'attention':
      return normalizeAttention(data);
    case 'stock_snapshot':
      return normalizeStockSnapshot(data);
    case 'recent_activity':
      return normalizeRecentActivity(data);
    case 'main_chart':
      return normalizeMainChart(data);
  }
}

/* ------------------------- exact display formatting ------------------------- */

/** Exact minor-unit formatting. Never coerce money to Number, even above MAX_SAFE_INTEGER. */
export function formatDashboardMoney(
  value: string,
  currency: string,
  language: string,
): string {
  if (!/^-?\d+$/.test(value)) throw new Error('Invalid minor-unit amount');
  const amount = BigInt(value);
  const locale = `${language.split('-')[0]}-u-nu-latn`;
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10n ** BigInt(digits);
  const absolute = amount < 0n ? -amount : amount;
  const major = absolute / scale;
  const fraction = (absolute % scale).toString().padStart(digits, '0');
  const signed = amount < 0n ? -(major || 1n) : major;
  return formatter
    .formatToParts(signed)
    .map((part) => {
      if (part.type === 'fraction') return fraction;
      if (part.type === 'integer' && major === 0n) return '0';
      return part.value;
    })
    .join('');
}

/** Basis points are integer strings; preserve sign and two decimal places without floating math. */
export function formatDashboardChange(value: string | null): string | null {
  if (value === null) return null;
  if (!/^-?\d+$/.test(value)) throw new Error('Invalid basis points');
  const bpValue = BigInt(value);
  const abs = bpValue < 0n ? -bpValue : bpValue;
  return `${bpValue < 0n ? '-' : bpValue > 0n ? '+' : ''}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}%`;
}

/* --------------------------------- queries --------------------------------- */

export const getDashboardLayoutQueryKey = (orgId: string) =>
  ['dashboard', orgId, 'layout'] as const;

export const getDashboardWidgetQueryKey = (
  orgId: string,
  widgetId: DashboardWidgetId,
  params: DashboardRangeInput,
) => ['dashboard', orgId, 'widgets', widgetId, params] as const;

/** Dates are sent only for a custom range, as the server requires. */
export function buildDashboardWidgetQuery(params: DashboardRangeInput): string {
  const query = new URLSearchParams({
    range: params.range,
    compare: params.compare,
  });
  if (params.range === 'custom' && params.from && params.to) {
    query.set('from', params.from);
    query.set('to', params.to);
  }
  return query.toString();
}

export function useDashboardLayout(
  orgId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getDashboardLayoutQueryKey(orgId),
    queryFn: async () =>
      normalizeDashboardLayout(
        await apiClient.get(`/dashboard/organizations/${orgId}/layout`),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useDashboardWidget(
  orgId: string,
  widgetId: DashboardWidgetId,
  params: DashboardRangeInput = { range: 'this_month', compare: 'true' },
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getDashboardWidgetQueryKey(orgId, widgetId, params),
    queryFn: async () =>
      normalizeDashboardWidget(
        await apiClient.get(
          `/dashboard/organizations/${orgId}/widgets/${widgetId}?${buildDashboardWidgetQuery(params)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    // A 403/404/422 is a permission, unknown-widget or bad-range answer,
    // not a transient failure: do not retry it. Mirrors web's retry rule,
    // which reads the status off the Axios error; here it is ApiError.status.
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 403 || error.status === 404 || error.status === 422)
      ) {
        return false;
      }
      return failureCount < 2;
    },
  });
}
