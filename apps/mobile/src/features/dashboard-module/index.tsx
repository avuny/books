/**
 * Dashboard (Home) container. Only the container calls `useTranslation`,
 * API hooks, or the query client; it builds already-translated `copy`
 * and already-formatted values and passes them to the pure
 * `DashboardHomeView`. The feature never navigates: quick-action taps
 * and activity taps call `onAction` / `onOpenActivity` and the route
 * decides the destination (quick actions and tap-through resolve to
 * real Phase 3 routes; rows with no detail route are not openable).
 *
 * Data:
 * - Organisations: the shared `OrgProvider` (`useOrg()` in
 *   `src/providers/org-context.tsx`) — `GET
 *   /organization-users/me/organizations`. The Home switcher calls
 *   `setOrgId`, so switching here switches the shell, the Create
 *   sheet and the More screen too. The `organization/[orgId]` route
 *   still passes its route `orgId` prop, which wins over the
 *   provider selection while that route is mounted.
 * - Metrics/activity: `GET /dashboard/organizations/{orgId}/layout` +
 *   `GET /dashboard/organizations/{orgId}/widgets/{widgetId}`.
 *   ONLY widgets the layout returns are rendered, in layout order.
 *   Each widget loads independently (`WidgetLoader` below) so one slow
 *   widget shows a skeleton instead of blocking the screen.
 * - Charts: `main_chart` is fetched a second time with range
 *   `last_12_months` (Home's default `this_month` would give a single
 *   monthly point — no trend to draw). The chart sections own the
 *   widget's loading/error states, so there is no `main_chart` text
 *   summary and no `this_month` fetch for it.
 * - Quick actions: gated per-key by `useMyPermissions` (GET
 *   /roles/me/organizations/{orgId}/permissions) — an action is
 *   offered iff the caller holds `create:<module>`. Fail closed:
 *   no snapshot, no actions. The server 403 remains the enforcement.
 * - Org switcher: switching with a non-empty outbox warns first
 *   (`getOrgSwitchWarning` + blocking Dialog) — the drain's safety
 *   across an org change is unverified, so the switch never proceeds
 *   silently. See `src/lib/sync/signout.ts`.
 *
 * Deliberately omitted — see `./lib/home.ts` and the pure view:
 * notifications badge (no backend — the header bell opens the
 * notifications screen, which honestly reports that none exist yet),
 * user profile/avatar (no endpoint), "Record expense" (no expense
 * module), "Create invoice" quick action (no standalone invoice-create
 * flow anywhere — invoices are created from a POSTED delivery),
 * full activity feed / pagination (no feed endpoint; the widget's 10
 * rows are the whole feed — the list is pagination-ready, but
 * `hasMore` is false until such an endpoint exists).
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { RefreshControl } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type {
  DashboardLayoutItem,
  DashboardWidgetId,
  DashboardWidgetResponse,
} from '@avuny/contracts/dashboard';
import { useLocale } from '../../i18n/use-locale';
import { useOrg } from '../../providers/org-context';
import {
  Dialog,
  EmptyState,
  ErrorState,
  Screen,
  SkeletonCard,
} from '../../design-system';
import { useMyPermissions } from '../permissions-module/permissions-api';
import {
  getOrgSwitchWarning,
  hasPendingOutbox,
} from '../../lib/sync/signout';
import {
  changeTone,
  formatDashboardChange,
  formatDashboardMoney,
  getDashboardWidgetQueryKey,
  isKpiWidget,
  normalizeAttention,
  normalizeCashBreakdown,
  normalizeDashboardWidgetData,
  normalizeMainChart,
  normalizePayables,
  normalizeReceivables,
  normalizeRecentActivity,
  normalizeStockSnapshot,
  parseKpi,
  useDashboardLayout,
  useDashboardWidget,
  type ActivityData,
  type AgingData,
  type AttentionData,
  type CashData,
  type KpiData,
  type RecentActivityRow,
  type StockData,
} from './dashboard-api';
import type { DashboardRangeInput } from './types';
import {
  DashboardHomeView,
  type HomeActivityRow,
  type HomeActivitySection,
  type HomeAttentionRow,
  type HomeChartSection,
  type HomeCopy,
  type HomeMetric,
  type HomeSummary,
} from './dashboard-view';
import {
  pickSeries,
  planChartSections,
  shapeMonthlyBars,
  type ChartSeriesKey,
} from './lib/chart';
import {
  activityDetailHref,
  widgetFeedPage,
} from './lib/activity-feed';
import {
  groupActivityRows,
  orgInitials,
  visibleQuickActions,
  type ActivityGroupKey,
  type QuickActionKey,
} from './lib/home';

/** The widget range the Home screen uses: this month, vs previous. */
const DEFAULT_RANGE: DashboardRangeInput = {
  range: 'this_month',
  compare: 'true',
};

/**
 * The range the chart sections use: the last 12 months, no comparison.
 * `main_chart` points are monthly buckets (at most 12); Home's default
 * `this_month` range would return a single point and no trend to draw.
 */
const CHART_RANGE: DashboardRangeInput = {
  range: 'last_12_months',
  compare: 'false',
};

export interface DashboardViewProps {
  /** Header trailing slot (the tabs Home route passes the More action). */
  headerAction?: ReactNode;
  /**
   * Org to show. From the `organization/[orgId]` route when present;
   * when omitted (tabs Home) the shared `OrgProvider` selection is
   * the current org and the switcher changes it app-wide.
   */
  orgId?: string;
  /** Quick-action tap. The route decides the destination; actions with
   * no screen yet call this and the route shows nothing yet. */
  onAction?: (key: QuickActionKey) => void;
  /** Activity-row tap. The route decides the destination. */
  onOpenActivity?: (row: RecentActivityRow) => void;
  /** Notifications-bell tap. The route decides the destination. */
  onOpenNotifications?: () => void;
  /** Fired when the user picks another org in the switcher. */
  onOrgChange?: (orgId: string) => void;
}

/* ----------------------- per-widget loading ----------------------- */

type WidgetLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; response: DashboardWidgetResponse };

/**
 * One loader per layout widget. Hooks cannot loop over a variable-length
 * layout, so each loader owns one `useDashboardWidget` call and reports
 * its result up via `onLoad` (stable identity, no re-render loop: the
 * container only sets state when the load actually changed).
 */
function WidgetLoader({
  orgId,
  widgetId,
  onLoad,
}: {
  orgId: string;
  widgetId: DashboardWidgetId;
  onLoad: (widgetId: DashboardWidgetId, load: WidgetLoad) => void;
}) {
  const query = useDashboardWidget(orgId, widgetId, DEFAULT_RANGE);
  const { data, isError, isPending } = query;
  useEffect(() => {
    if (isPending) onLoad(widgetId, { status: 'loading' });
    else if (isError) onLoad(widgetId, { status: 'error' });
    else if (data) onLoad(widgetId, { status: 'ready', response: data });
  }, [widgetId, isPending, isError, data, onLoad]);
  return null;
}

/* ----------------- translated labels for server keys ----------------- */

/**
 * Server keys have no free-form fallback: activity types, attention
 * rows and chart series each map to an explicit contracts key. An
 * unknown key falls back to the key itself (server data, not invented
 * copy) rather than a made-up label.
 */
function useServerLabels() {
  const { t } = useTranslation();
  return {
    // Widget titles come from the top-level `dashboard:widgets.*` map
    // (the same map web's widget cards use) — NOT `ui.widgets.*`,
    // which only holds the two Home section titles
    // (recent_activity / attention). The old `ui.widgets.${id}` path
    // resolved for those two ids only and rendered the raw key
    // fragment for the other twelve widgets.
    widgetLabel: (id: DashboardWidgetId): string =>
      t(`dashboard:widgets.${id}`),
    activityTypeLabel: (type: string): string => {
      switch (type) {
        case 'sales_invoice':
          return t('dashboard:ui.activityTypes.sales_invoice');
        case 'vendor_bill':
          return t('dashboard:ui.activityTypes.vendor_bill');
        case 'customer_payment':
          return t('dashboard:ui.activityTypes.customer_payment');
        case 'vendor_payment':
          return t('dashboard:ui.activityTypes.vendor_payment');
        case 'purchase_receipt':
          return t('dashboard:ui.activityTypes.purchase_receipt');
        case 'sales_delivery':
          return t('dashboard:ui.activityTypes.sales_delivery');
        default:
          return type;
      }
    },
    attentionRowLabel: (key: string): string => {
      switch (key) {
        case 'draft_sales_invoices':
          return t('dashboard:ui.attentionRows.draft_sales_invoices');
        case 'draft_vendor_bills':
          return t('dashboard:ui.attentionRows.draft_vendor_bills');
        case 'draft_purchase_receipts':
          return t('dashboard:ui.attentionRows.draft_purchase_receipts');
        case 'draft_sales_deliveries':
          return t('dashboard:ui.attentionRows.draft_sales_deliveries');
        case 'purchase_orders_to_receive':
          return t('dashboard:ui.attentionRows.purchase_orders_to_receive');
        case 'open_accounting_periods':
          return t('dashboard:ui.attentionRows.open_accounting_periods');
        case 'overdue_receivables':
          return t('dashboard:ui.attentionRows.overdue_receivables');
        case 'overdue_payables':
          return t('dashboard:ui.attentionRows.overdue_payables');
        case 'items_below_reorder':
          return t('dashboard:ui.attentionRows.items_below_reorder');
        case 'receipts_not_billed':
          return t('dashboard:ui.attentionRows.receipts_not_billed');
        default:
          return key;
      }
    },
    chartSeriesLabel: (key: string): string => {
      switch (key) {
        case 'income':
          return t('dashboard:ui.series.income');
        case 'expenses':
          return t('dashboard:ui.series.expenses');
        case 'sales':
          return t('dashboard:ui.series.sales');
        case 'purchases':
          return t('dashboard:ui.series.purchases');
        default:
          return key;
      }
    },
  };
}

/* ------------------------------ container ----------------------------- */

export function DashboardView({
  headerAction,
  orgId: orgIdProp,
  onAction,
  onOpenActivity,
  onOpenNotifications,
  onOrgChange,
}: DashboardViewProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const labels = useServerLabels();

  const orgCtx = useOrg();
  const organizations = orgCtx.organizations;

  // Org picked in the switcher wins over the route prop until the route
  // prop itself changes (navigating to another org resets the override).
  // With no route prop (tabs Home) the shared provider selection is the
  // current org, so switching in More or Home moves the whole shell.
  const [overrideOrgId, setOverrideOrgId] = useState<string | null>(null);
  const propOrgIdRef = useRef(orgIdProp);
  if (propOrgIdRef.current !== orgIdProp) {
    propOrgIdRef.current = orgIdProp;
    setOverrideOrgId(null);
  }

  const effectiveOrgId =
    overrideOrgId ?? orgIdProp ?? orgCtx.orgId ?? null;

  const layoutQuery = useDashboardLayout(effectiveOrgId ?? '', {
    enabled: effectiveOrgId !== null,
  });
  const permissionsQuery = useMyPermissions(effectiveOrgId ?? '', {
    enabled: effectiveOrgId !== null,
  });
  // The chart sections' own fetch of main_chart (last 12 months).
  // Enabled only once the layout says the widget is visible for this
  // caller — otherwise the server would answer 403 for a widget the
  // layout already withheld.
  const chartQuery = useDashboardWidget(
    effectiveOrgId ?? '',
    'main_chart',
    CHART_RANGE,
    {
      enabled:
        effectiveOrgId !== null &&
        (layoutQuery.data?.widgets.some((w) => w.id === 'main_chart') ??
          false),
    },
  );

  const [widgetLoads, setWidgetLoads] = useState<
    Partial<Record<DashboardWidgetId, WidgetLoad>>
  >({});
  // A new org (or a fresh layout) starts every widget loading again.
  useEffect(() => {
    setWidgetLoads({});
  }, [effectiveOrgId]);

  const handleWidgetLoad = useCallback(
    (widgetId: DashboardWidgetId, load: WidgetLoad) => {
      setWidgetLoads((prev) => {
        const existing = prev[widgetId];
        if (
          existing?.status === load.status &&
          (load.status !== 'ready' ||
            (existing.status === 'ready' &&
              existing.response === load.response))
        ) {
          return prev;
        }
        return { ...prev, [widgetId]: load };
      });
    },
    [],
  );

  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    if (!effectiveOrgId) return;
    setRefreshing(true);
    try {
      await Promise.all([
        layoutQuery.refetch(),
        permissionsQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: ['dashboard', effectiveOrgId, 'widgets'],
        }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [effectiveOrgId, queryClient, layoutQuery, permissionsQuery]);

  /**
   * Org-switch guard (same Dialog pattern as sign-out in More): a
   * non-empty outbox warns first and the switch only proceeds on
   * confirm — never silently. `doSelectOrg` is the actual switch
   * (provider selection + route override + `onOrgChange`).
   */
  const [pendingOrgId, setPendingOrgId] = useState<string | null>(null);
  const [orgSwitchWarning, setOrgSwitchWarning] = useState<string | null>(
    null,
  );
  const [orgSwitchDialogOpen, setOrgSwitchDialogOpen] = useState(false);

  const doSelectOrg = useCallback(
    (id: string) => {
      if (!orgIdProp) orgCtx.setOrgId(id);
      setOverrideOrgId(id);
      onOrgChange?.(id);
    },
    [orgIdProp, onOrgChange, orgCtx],
  );

  const handleSelectOrg = useCallback(
    async (id: string) => {
      if (await hasPendingOutbox()) {
        setPendingOrgId(id);
        setOrgSwitchWarning(await getOrgSwitchWarning());
        setOrgSwitchDialogOpen(true);
        return;
      }
      doSelectOrg(id);
    },
    [doSelectOrg],
  );

  const handleOrgSwitchConfirm = useCallback(() => {
    setOrgSwitchDialogOpen(false);
    setOrgSwitchWarning(null);
    if (pendingOrgId) doSelectOrg(pendingOrgId);
    setPendingOrgId(null);
  }, [doSelectOrg, pendingOrgId]);

  const handleOrgSwitchCancel = useCallback(() => {
    setOrgSwitchDialogOpen(false);
    setOrgSwitchWarning(null);
    setPendingOrgId(null);
  }, []);

  const handleRetryWidget = useCallback(
    (widgetId: DashboardWidgetId) => {
      if (!effectiveOrgId) return;
      void queryClient.invalidateQueries({
        queryKey: getDashboardWidgetQueryKey(
          effectiveOrgId,
          widgetId,
          DEFAULT_RANGE,
        ),
      });
      // main_chart is also fetched for the charts (last 12 months).
      if (widgetId === 'main_chart') {
        void queryClient.invalidateQueries({
          queryKey: getDashboardWidgetQueryKey(
            effectiveOrgId,
            widgetId,
            CHART_RANGE,
          ),
        });
      }
    },
    [effectiveOrgId, queryClient],
  );

  const copy: HomeCopy = {
    subtitle: t('dashboard:ui.subtitle'),
    switchOrgTitle: t('organization:actions.switch'),
    quickActionsTitle: t('common:actions.create'),
    activityTitle: t('dashboard:ui.widgets.recent_activity'),
    activityEmptyTitle: t('dashboard:ui.none'),
    attentionTitle: t('dashboard:ui.widgets.attention'),
    noWidgetsTitle: t('dashboard:ui.noWidgets'),
    chartEmptyTitle: t('dashboard:ui.none'),
    chartTruncatedNote: t('dashboard:ui.truncated'),
    widgetError: t('dashboard:ui.error'),
    notificationsLabel: t('user:menu.notifications'),
    retryLabel: t('dashboard:ui.retry'),
  };

  const quickActionLabel = (key: QuickActionKey): string => {
    switch (key) {
      case 'record_payment':
        return t('customer-payment:ui.dialog.open');
      case 'create_sales_order':
        return t('sales-order:list.newButton');
      case 'add_customer':
        return t('party:actions.create.CUSTOMER');
      case 'create_purchase_order':
        return t('purchase-order:list.newButton');
      case 'add_item':
        return t('item:actions.create');
      case 'stock_adjustment':
        return t('inventory-adjustment:list.newButton');
    }
  };

  /* ------------------------- top-level states ------------------------- */

  if (orgCtx.isLoading) {
    return (
      <Screen testID="dashboard-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    if (orgCtx.isError) {
      return (
        <Screen testID="dashboard-screen">
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={copy.retryLabel}
            onRetry={() => orgCtx.refetch()}
          />
        </Screen>
      );
    }
    return (
      <Screen testID="dashboard-screen">
        <EmptyState title={copy.noWidgetsTitle} />
      </Screen>
    );
  }

  const currentOrg =
    organizations.find((org) => org.orgId === effectiveOrgId) ??
    organizations[0]!;
  const layout = layoutQuery.data;

  if (layoutQuery.isPending) {
    return (
      <Screen testID="dashboard-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (layoutQuery.isError || !layout) {
    return (
      <Screen testID="dashboard-screen">
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={copy.retryLabel}
          onRetry={() => void layoutQuery.refetch()}
        />
      </Screen>
    );
  }

  /* ---------------------- widget -> view props ------------------------ */

  const money = (value: string, currency: string): string =>
    formatDashboardMoney(value, currency, locale);

  const metricFromKpi = (
    item: DashboardLayoutItem,
    kpi: KpiData,
  ): HomeMetric => {
    const tone = changeTone(item.id, kpi.changeBp);
    return {
      id: item.id,
      status: 'ready',
      label: labels.widgetLabel(item.id),
      value: money(kpi.value, kpi.currency),
      delta:
        kpi.changeBp === null ? null : Number(kpi.changeBp) / 100,
      deltaLabel:
        formatDashboardChange(kpi.changeBp) ?? undefined,
      deltaTone:
        tone === 'good'
          ? 'positive'
          : tone === 'bad'
            ? 'negative'
            : 'neutral',
      previousLabel:
        kpi.previous === null
          ? undefined
          : `${t('dashboard:ui.previous')}: ${money(kpi.previous, kpi.currency)}`,
    };
  };

  const metricFromAging = (
    item: DashboardLayoutItem,
    aging: AgingData,
  ): HomeMetric => ({
    id: item.id,
    status: 'ready',
    label: labels.widgetLabel(item.id),
    value: money(aging.total, aging.currency),
    previousLabel: `${t('dashboard:ui.overdue')}: ${money(aging.overdue, aging.currency)}`,
  });

  const formatActivityDate = (iso: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  };

  /**
   * Group headers without inventing locale keys: no "today" /
   * "yesterday" / "earlier" key exists in contracts, so today and
   * yesterday come from `Intl.RelativeTimeFormat` (platform locale
   * data, like date formatting) and "earlier" shows the formatted
   * date range of its rows. A contracts key for these three labels is
   * the follow-up; see TODO.md.
   */
  const activitySectionTitle = (
    key: ActivityGroupKey,
    rows: RecentActivityRow[],
  ): string => {
    const relative = new Intl.RelativeTimeFormat(locale, {
      numeric: 'auto',
    });
    const capitalise = (s: string): string =>
      s.length > 0 ? s.charAt(0).toUpperCase() + s.slice(1) : s;
    if (key === 'today') return capitalise(relative.format(0, 'day'));
    if (key === 'yesterday')
      return capitalise(relative.format(-1, 'day'));
    const dayFormat = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
    });
    const days = rows
      .map((row) => row.date.slice(0, 10))
      .sort()
      .filter(Boolean);
    const first = days[0];
    const last = days[days.length - 1];
    if (!first || !last) return '';
    if (first === last) return dayFormat.format(new Date(`${first}T00:00:00`));
    return `${dayFormat.format(new Date(`${first}T00:00:00`))} – ${dayFormat.format(new Date(`${last}T00:00:00`))}`;
  };

  const metrics: HomeMetric[] = [];
  const summaries: HomeSummary[] = [];
  let attention: DashboardHomeViewPropsAttention = null;
  let activity: DashboardHomeViewPropsActivity = null;

  for (const item of layout.widgets) {
    // main_chart is owned by the chart sections (12-month query below),
    // not by a text summary, and has no this_month WidgetLoader.
    if (item.id === 'main_chart') continue;
    const load = widgetLoads[item.id];
    if (!load || load.status === 'loading') {
      pushLoadingSlot(item);
      continue;
    }
    if (load.status === 'error') {
      pushErrorSlot(item);
      continue;
    }
    const data = normalizeDashboardWidgetData(
      load.response.id,
      load.response.data,
    );
    if (data === null) {
      // Malformed payload: never a plausible zero — show the error slot.
      pushErrorSlot(item);
      continue;
    }
    pushReadySlot(item, data);
  }

  // Helpers are declared below the loop as function declarations so they
  // hoist; they close over the arrays above.
  function pushLoadingSlot(item: DashboardLayoutItem): void {
    if (isKpiWidget(item.id) || item.id === 'receivables' || item.id === 'payables') {
      metrics.push({ id: item.id, status: 'loading', label: labels.widgetLabel(item.id) });
    } else if (item.id === 'attention') {
      attention = { status: 'loading', rows: [] };
    } else if (item.id === 'recent_activity') {
      activity = { status: 'loading', sections: [], ...widgetFeedPage() };
    } else {
      summaries.push({ id: item.id, status: 'loading', title: labels.widgetLabel(item.id), lines: [] });
    }
  }

  function pushErrorSlot(item: DashboardLayoutItem): void {
    if (isKpiWidget(item.id) || item.id === 'receivables' || item.id === 'payables') {
      metrics.push({ id: item.id, status: 'error', label: labels.widgetLabel(item.id) });
    } else if (item.id === 'attention') {
      attention = { status: 'error', rows: [] };
    } else if (item.id === 'recent_activity') {
      activity = { status: 'error', sections: [], ...widgetFeedPage() };
    } else {
      summaries.push({ id: item.id, status: 'error', title: labels.widgetLabel(item.id), lines: [] });
    }
  }

  function pushReadySlot(
    item: DashboardLayoutItem,
    data: NonNullable<ReturnType<typeof normalizeDashboardWidgetData>>,
  ): void {
    if (isKpiWidget(item.id)) {
      const kpi = parseKpi(data);
      metrics.push(
        kpi
          ? metricFromKpi(item, kpi)
          : { id: item.id, status: 'error', label: labels.widgetLabel(item.id) },
      );
      return;
    }
    switch (item.id) {
      case 'receivables':
      case 'payables': {
        const aging =
          item.id === 'receivables'
            ? normalizeReceivables(data)
            : normalizePayables(data);
        metrics.push(
          aging
            ? metricFromAging(item, aging)
            : { id: item.id, status: 'error', label: labels.widgetLabel(item.id) },
        );
        return;
      }
      case 'attention': {
        const attentionData: AttentionData | null =
          normalizeAttention(data);
        attention =
          attentionData === null
            ? { status: 'error', rows: [] }
            : {
                status: 'ready',
                rows: attentionData.rows.map(
                  (attentionRow): HomeAttentionRow => ({
                    label: labels.attentionRowLabel(attentionRow.key),
                    count: attentionRow.count,
                    amount:
                      attentionRow.amount !== undefined &&
                      attentionRow.currency !== undefined
                        ? money(attentionRow.amount, attentionRow.currency)
                        : undefined,
                  }),
                ),
              };
        return;
      }
      case 'recent_activity': {
        const activityData: ActivityData | null =
          normalizeRecentActivity(data);
        activity =
          activityData === null
            ? { status: 'error', sections: [], ...widgetFeedPage() }
            : {
                status: 'ready',
                ...widgetFeedPage(),
                sections: groupActivityRows(
                  activityData.rows,
                  new Date(),
                ).map(
                  (group): HomeActivitySection => ({
                    key: group.key,
                    title: activitySectionTitle(group.key, group.rows),
                    rows: group.rows.map(
                      (row): HomeActivityRow => ({
                        row,
                        title: labels.activityTypeLabel(row.type),
                        description: row.counterparty ?? undefined,
                        reference: row.number,
                        amount:
                          row.amount !== null && row.currency !== null
                            ? money(row.amount, row.currency)
                            : undefined,
                        timestamp: formatActivityDate(row.postedAt),
                        openable:
                          activityDetailHref(row, effectiveOrgId!) !== null,
                      }),
                    ),
                  }),
                ),
              };
        return;
      }
      case 'cash_breakdown': {
        const cash: CashData | null = normalizeCashBreakdown(data);
        summaries.push(
          cash === null
            ? { id: item.id, status: 'error', title: labels.widgetLabel(item.id), lines: [] }
            : {
                id: item.id,
                status: 'ready',
                title: labels.widgetLabel(item.id),
                lines: [
                  money(cash.total, cash.currency),
                  `${t('dashboard:ui.cashAccounts')}: ${cash.accounts.length}`,
                ],
              },
        );
        return;
      }
      case 'stock_snapshot': {
        const stock: StockData | null = normalizeStockSnapshot(data);
        summaries.push(
          stock === null
            ? { id: item.id, status: 'error', title: labels.widgetLabel(item.id), lines: [] }
            : {
                id: item.id,
                status: 'ready',
                title: labels.widgetLabel(item.id),
                lines: [
                  `${t('dashboard:ui.belowReorder')}: ${stock.belowReorder}`,
                  `${t('dashboard:ui.zeroOrNegative')}: ${stock.zeroOrNegative}`,
                ],
              },
        );
        return;
      }
    }
  }

  /* ------------------------- chart sections ------------------------- */

  /**
   * Charts from the 12-month `main_chart` fetch. The section titles
   * reuse the widget labels (`sales`, `purchases`, `main_chart` for
   * the income/expenses pair); the legend labels reuse the series
   * labels. No new locale keys were needed. A caller whose server
   * response carries no chartable series gets one empty section
   * rather than a silently missing widget.
   */
  const chartCovered = layout.widgets.some((w) => w.id === 'main_chart');
  const charts: HomeChartSection[] = [];
  if (chartCovered) {
    const chartTitle = labels.widgetLabel('main_chart');
    if (chartQuery.isPending) {
      charts.push({
        id: 'main_chart',
        title: chartTitle,
        status: 'loading',
        months: [],
        legend: [],
        isEmpty: false,
        truncated: false,
      });
    } else if (chartQuery.isError || !chartQuery.data) {
      charts.push({
        id: 'main_chart',
        title: chartTitle,
        status: 'error',
        months: [],
        legend: [],
        isEmpty: false,
        truncated: false,
      });
    } else {
      const chartData = normalizeMainChart(chartQuery.data.data);
      if (chartData === null) {
        charts.push({
          id: 'main_chart',
          title: chartTitle,
          status: 'error',
          months: [],
          legend: [],
          isEmpty: false,
          truncated: false,
        });
      } else {
        const seriesLabels: ReadonlyMap<ChartSeriesKey, string> = new Map(
          (['income', 'expenses', 'sales', 'purchases'] as const).map(
            (key) => [key, labels.chartSeriesLabel(key)] as const,
          ),
        );
        const monthLabel = (
          month: string,
          style: 'short' | 'long',
        ): string => {
          const date = new Date(`${month}-01T00:00:00`);
          if (Number.isNaN(date.getTime())) return month;
          return new Intl.DateTimeFormat(locale, {
            month: style,
            ...(style === 'long' ? { year: 'numeric' } : {}),
          }).format(date);
        };
        const plans = planChartSections(chartData);
        if (plans.length === 0) {
          charts.push({
            id: 'main_chart',
            title: chartTitle,
            status: 'ready',
            months: [],
            legend: [],
            isEmpty: true,
            truncated: false,
          });
        }
        for (const plan of plans) {
          const shaped = shapeMonthlyBars(
            pickSeries(chartData, plan.seriesKeys),
            seriesLabels,
            {
              formatMoney: (value) => money(value, chartData.currency),
              formatMonthShort: (month) => monthLabel(month, 'short'),
              formatMonthLong: (month) => monthLabel(month, 'long'),
            },
            chartData.truncated ?? false,
          );
          charts.push({
            id: plan.id,
            title:
              plan.id === 'income-expenses'
                ? chartTitle
                : labels.widgetLabel(plan.id),
            status: 'ready',
            months: shaped.months,
            legend: shaped.legend,
            isEmpty: shaped.isEmpty,
            truncated: shaped.truncated,
          });
        }
      }
    }
  }

  const quickActions = visibleQuickActions(
    permissionsQuery.data ?? null,
  ).map((key) => ({ key, label: quickActionLabel(key) }));

  return (
    <Screen
      testID="dashboard-screen"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      {layout.widgets
        .filter((item) => item.id !== 'main_chart')
        .map((item) => (
          <WidgetLoader
            key={`${effectiveOrgId}:${item.id}`}
            orgId={effectiveOrgId}
            widgetId={item.id}
            onLoad={handleWidgetLoad}
          />
        ))}
      <DashboardHomeView
        headerAction={headerAction}
        copy={copy}
        orgName={currentOrg.name}
        initials={orgInitials(currentOrg.name)}
        organizations={organizations.map((org) => ({
          orgId: org.orgId,
          name: org.name,
        }))}
        selectedOrgId={effectiveOrgId}
        onSelectOrg={handleSelectOrg}
        metrics={metrics}
        charts={charts}
        quickActions={quickActions}
        onAction={(key) => onAction?.(key)}
        attention={attention}
        summaries={summaries}
        activity={activity}
        onRetryWidget={handleRetryWidget}
        onOpenActivity={(row) => onOpenActivity?.(row)}
        onOpenNotifications={() => onOpenNotifications?.()}
      />
      <Dialog
        visible={orgSwitchDialogOpen}
        title={t('organization:actions.switch')}
        description={orgSwitchWarning ?? ''}
        confirmLabel={t('organization:actions.switch')}
        cancelLabel={t('common:actions.cancel', 'Cancel')}
        onConfirm={handleOrgSwitchConfirm}
        onCancel={handleOrgSwitchCancel}
        destructive
      />
    </Screen>
  );
}

type DashboardHomeViewPropsAttention =
  | { status: 'loading' | 'error' | 'ready'; rows: HomeAttentionRow[] }
  | null;
type DashboardHomeViewPropsActivity =
  | {
      status: 'loading' | 'error' | 'ready';
      sections: HomeActivitySection[];
      hasMore: boolean;
      isLoadingMore: boolean;
      onLoadMore?: () => void;
      loadMoreLabel?: string;
    }
  | null;

export * from './dashboard-api';
export { DashboardHomeView } from './dashboard-view';
export { ActivityFeedList } from './activity-feed-list';
export type { ActivityFeedListProps } from './activity-feed-list';
export * from './components';
export * from './lib/activity-feed';
export * from './lib/chart';
export type {
  HomeActivityRow,
  HomeActivitySection,
  HomeAttentionRow,
  HomeChartBarValue,
  HomeChartLegendItem,
  HomeChartMonth,
  HomeChartSection,
  HomeCopy,
  HomeMetric,
  HomeSummary,
} from './dashboard-view';
export * from './lib/home';
export type {
  DashboardLayout,
  DashboardRangeInput,
  DashboardRangePreset,
  DashboardWidgetId,
  DashboardWidgetResponse,
} from './types';
