/**
 * Home screen pure view. All strings arrive already translated in `copy`
 * (only the container calls `t()`); all data arrives already formatted.
 * No API hooks, no navigation, no `t()` here — taps call the callbacks
 * and the route decides where to go.
 *
 * Deliberately NOT rendered (AUDIT.md §c):
 * - No notifications badge (gap 1: no backend, nothing real to
 *   count — the header bell opens the notifications screen, which
 *   honestly reports that notifications are not available yet).
 * - No user avatar/name (gap 4: no profile endpoint). The circle shows
 *   the ORG initials only; see `orgInitials` in `./lib/home.ts`.
 * - No "view all activity" link (gap 2: the feed IS the
 *   `recent_activity` widget, capped at 10 rows by the server — there
 *   is no paginated feed endpoint). The feed list is pagination-ready
 *   (`ActivityFeedList`: `hasMore` / `onLoadMore`), but with the
 *   widget source `hasMore` is false so no Load More control renders.
 * - No cash-flow chart (Phase 4A gap 1): no endpoint returns cash
 *   inflows/outflows over time, so income-vs-expenses is shown as
 *   what it is (accrual P&L / posted documents), never as cash flow.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { DashboardWidgetId } from '@avuny/contracts/dashboard';
import {
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ListRow,
  MetricCard,
  SectionHeader,
  SkeletonCard,
  type MetricDeltaTone,
} from '../../design-system';
import { ActivityFeedList } from './activity-feed-list';
import { ChartSection } from './components/chart-section';
import type { QuickActionKey } from './lib/home';
import type { ActivityGroupKey } from './lib/home';
import type { RecentActivityRow } from './dashboard-api';

export interface HomeMetric {
  id: DashboardWidgetId;
  status: 'loading' | 'error' | 'ready';
  label: string;
  value?: string;
  delta?: number | null;
  deltaLabel?: string;
  deltaTone?: MetricDeltaTone;
  previousLabel?: string;
}

export interface HomeSummary {
  id: string;
  status: 'loading' | 'error' | 'ready';
  title: string;
  lines: string[];
}

export interface HomeAttentionRow {
  label: string;
  count: number;
  amount?: string;
}

export interface HomeActivityRow {
  row: RecentActivityRow;
  title: string;
  description?: string;
  reference: string;
  amount?: string;
  timestamp: string;
  /**
   * True only when the row's entity has a real detail route
   * (`activityDetailHref` in `./lib/activity-feed.ts`). Non-openable
   * rows render without any tap affordance.
   */
  openable: boolean;
}

export interface HomeActivitySection {
  key: ActivityGroupKey;
  title: string;
  rows: HomeActivityRow[];
}

/** One drawable bar value: exact formatted amount + a height ratio. */
export interface HomeChartBarValue {
  key: string;
  label: string;
  formattedValue: string;
  /** Bar height in percent of the chart max. Drawing only. */
  heightPct: number;
}

export interface HomeChartMonth {
  month: string;
  monthLabel: string;
  monthTitle: string;
  values: HomeChartBarValue[];
}

export interface HomeChartLegendItem {
  key: string;
  label: string;
  swatchClassName: string;
}

/**
 * One chart section, shaped from the `main_chart` widget
 * (`last_12_months` range). `id` is a section id (`sales`,
 * `purchases`, `income-expenses`, or `main_chart` for the
 * loading/error placeholder); retry always refetches `main_chart`.
 */
export interface HomeChartSection {
  id: string;
  title: string;
  status: 'loading' | 'error' | 'ready';
  months: HomeChartMonth[];
  legend: HomeChartLegendItem[];
  isEmpty: boolean;
  truncated: boolean;
}

export interface HomeCopy {
  /** Dashboard subtitle under the org name (`dashboard:ui.subtitle`). */
  subtitle: string;
  /** Org switcher sheet title (`organization:actions.switch`). */
  switchOrgTitle: string;
  /** Quick-actions section title (`common:actions.create`). */
  quickActionsTitle: string;
  /** Activity section title (`dashboard:ui.widgets.recent_activity`). */
  activityTitle: string;
  /** Empty activity title (`dashboard:ui.none`). */
  activityEmptyTitle: string;
  /** Attention section title (`dashboard:ui.widgets.attention`). */
  attentionTitle: string;
  /** Empty layout title (`dashboard:ui.noWidgets`). */
  noWidgetsTitle: string;
  /** Empty chart title (`dashboard:ui.none`). */
  chartEmptyTitle: string;
  /** Truncated-series note (`dashboard:ui.truncated`). */
  chartTruncatedNote: string;
  /** Per-widget load failure (`dashboard:ui.error`). */
  widgetError: string;
  /** Notifications bell accessibility label (`user:menu.notifications`). */
  notificationsLabel: string;
  /** Retry label (`dashboard:ui.retry`). */
  retryLabel: string;
}

export interface DashboardHomeViewProps {
  /** Header trailing slot. The route passes the More action; the view
   * stays navigation-free. */
  headerAction?: ReactNode;
  copy: HomeCopy;
  orgName: string;
  /** Org initials for the avatar circle — never a person's name. */
  initials: string;
  organizations: ReadonlyArray<{ orgId: string; name: string }>;
  selectedOrgId: string;
  onSelectOrg: (orgId: string) => void;
  /** KPI + aging widgets, in layout order. */
  metrics: HomeMetric[];
  /** Charts shaped from `main_chart` (`last_12_months` range). Empty
   * when the layout does not return `main_chart`; the chart section
   * owns its loading/error states, so `main_chart` has no text summary. */
  charts: HomeChartSection[];
  quickActions: ReadonlyArray<{ key: QuickActionKey; label: string }>;
  onAction: (key: QuickActionKey) => void;
  /** `null` when the layout does not return the attention widget. */
  attention: {
    status: 'loading' | 'error' | 'ready';
    rows: HomeAttentionRow[];
  } | null;
  /** Text summaries for main_chart / cash_breakdown / stock_snapshot. */
  summaries: HomeSummary[];
  /** `null` when the layout does not return recent_activity. */
  activity: {
    status: 'loading' | 'error' | 'ready';
    sections: HomeActivitySection[];
    /**
     * Pagination-ready feed state (`ActivityFeedPage`). With the widget
     * source there is no next page: `hasMore` is false and no Load More
     * control renders. `onLoadMore` / `loadMoreLabel` stay absent until
     * a paginated feed endpoint exists.
     */
    hasMore: boolean;
    isLoadingMore: boolean;
    onLoadMore?: () => void;
    loadMoreLabel?: string;
  } | null;
  onRetryWidget: (widgetId: DashboardWidgetId) => void;
  onOpenActivity: (row: RecentActivityRow) => void;
  /** Notifications-bell tap. The route decides the destination. */
  onOpenNotifications: () => void;
}

export function DashboardHomeView({
  headerAction,
  copy,
  orgName,
  initials,
  organizations,
  selectedOrgId,
  onSelectOrg,
  metrics,
  charts,
  quickActions,
  onAction,
  attention,
  summaries,
  activity,
  onRetryWidget,
  onOpenActivity,
  onOpenNotifications,
}: DashboardHomeViewProps) {
  const [orgSheetOpen, setOrgSheetOpen] = useState(false);

  return (
    <View className="gap-5">
      {/* Header: org avatar (initials) + org name + org switcher, and the
          notifications bell. The bell has NO badge: no unread count
          exists (no notifications backend), and a badge would be a
          fabricated number. It opens the notifications screen, which
          honestly reports that notifications are not available yet. */}
      <View className="flex-row items-center gap-1">
        <Pressable
          onPress={() => setOrgSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={copy.switchOrgTitle}
          className="min-h-11 min-w-0 flex-1 flex-row items-center gap-3 active:opacity-70"
        >
        <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary">
          <Text
            numberOfLines={1}
            className="text-lg font-semibold text-primary-foreground"
          >
            {initials}
          </Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={1}
            className="text-xl font-semibold text-foreground"
          >
            {orgName}
          </Text>
          <Text numberOfLines={1} className="text-sm text-muted-foreground">
            {copy.subtitle}
          </Text>
        </View>
        <Text aria-hidden className="text-xl text-muted-foreground">
          ⌄
        </Text>
        </Pressable>
        {headerAction}
        <Pressable
          onPress={onOpenNotifications}
          accessibilityRole="button"
          accessibilityLabel={copy.notificationsLabel}
          testID="home-notifications-button"
          className="min-h-11 min-w-11 items-center justify-center rounded-full active:bg-muted"
        >
          {/* Drawn bell: no icon dependency, no emoji. Dome + clapper in
              the theme foreground token, so it follows light/dark. */}
          <View aria-hidden className="items-center">
            <View className="h-3.5 w-4 rounded-t-full bg-foreground" />
            <View className="mt-0.5 h-1 w-1 rounded-full bg-foreground" />
          </View>
        </Pressable>
      </View>

      <BottomSheet
        visible={orgSheetOpen}
        onClose={() => setOrgSheetOpen(false)}
        title={copy.switchOrgTitle}
      >
        {organizations.map((org) => {
          const selected = org.orgId === selectedOrgId;
          return (
            <Pressable
              key={org.orgId}
              onPress={() => {
                onSelectOrg(org.orgId);
                setOrgSheetOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              className="min-h-11 flex-row items-center justify-between border-b border-border py-3 active:bg-muted"
            >
              <Text numberOfLines={1} className="flex-1 text-base text-foreground">
                {org.name}
              </Text>
              {selected ? (
                <Text aria-hidden className="text-base text-primary">
                  ✓
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </BottomSheet>

      {/* Metrics: only the KPI/aging widgets the layout returned. */}
      {metrics.length === 0 ? (
        <EmptyState title={copy.noWidgetsTitle} />
      ) : (
        <View className="flex-row flex-wrap gap-3">
          {metrics.map((metric) => (
            <View
              key={metric.id}
              className="min-w-[160px] grow basis-[48%]"
            >
              {metric.status === 'loading' ? (
                <SkeletonCard />
              ) : metric.status === 'error' ? (
                <Card>
                  <Text className="text-sm font-medium text-foreground">
                    {metric.label}
                  </Text>
                  <Text className="mt-1 text-sm text-destructive">
                    {copy.widgetError}
                  </Text>
                  <View className="mt-3">
                    <Button
                      label={copy.retryLabel}
                      variant="secondary"
                      size="sm"
                      onPress={() => onRetryWidget(metric.id)}
                    />
                  </View>
                </Card>
              ) : (
                <MetricCard
                  label={metric.label}
                  value={metric.value ?? ''}
                  delta={metric.delta}
                  deltaLabel={metric.deltaLabel}
                  deltaTone={metric.deltaTone}
                  previousLabel={metric.previousLabel}
                />
              )}
            </View>
          ))}
        </View>
      )}

      {/* Charts from main_chart (last 12 months), when the layout returns it. */}
      {charts.map((chart) => (
        <ChartSection
          key={chart.id}
          section={chart}
          copy={{
            emptyTitle: copy.chartEmptyTitle,
            errorText: copy.widgetError,
            retryLabel: copy.retryLabel,
            truncatedNote: copy.chartTruncatedNote,
          }}
          onRetry={() => onRetryWidget('main_chart')}
        />
      ))}

      {/* Quick actions: only modules visible in the sidebar. */}
      {quickActions.length > 0 ? (
        <View className="gap-3">
          <SectionHeader title={copy.quickActionsTitle} />
          <View className="flex-row flex-wrap gap-3">
            {quickActions.map((action) => (
              <View
                key={action.key}
                className="min-w-[160px] grow basis-[48%]"
              >
                <Button
                  label={action.label}
                  variant="secondary"
                  onPress={() => onAction(action.key)}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Attention widget, only if the layout returned it. */}
      {attention ? (
        <View className="gap-3">
          <SectionHeader title={copy.attentionTitle} />
          {attention.status === 'loading' ? (
            <SkeletonCard />
          ) : attention.status === 'error' ? (
            <Card>
              <Text className="text-sm text-destructive">
                {copy.widgetError}
              </Text>
              <View className="mt-3">
                <Button
                  label={copy.retryLabel}
                  variant="secondary"
                  size="sm"
                  onPress={() => onRetryWidget('attention')}
                />
              </View>
            </Card>
          ) : attention.rows.length > 0 ? (
            <Card>
              {attention.rows.map((attentionRow) => (
                <ListRow
                  key={attentionRow.label}
                  title={attentionRow.label}
                  subtitle={attentionRow.amount}
                  value={String(attentionRow.count)}
                />
              ))}
            </Card>
          ) : null}
        </View>
      ) : null}

      {/* Text summaries: cash by account, stock counts. main_chart
          renders as charts above, not a summary. */}
      {summaries.map((summary) => (
        <View key={summary.id} className="gap-3">
          <SectionHeader title={summary.title} />
          {summary.status === 'loading' ? (
            <SkeletonCard />
          ) : summary.status === 'error' ? (
            <Card>
              <Text className="text-sm text-destructive">
                {copy.widgetError}
              </Text>
              <View className="mt-3">
                <Button
                  label={copy.retryLabel}
                  variant="secondary"
                  size="sm"
                  onPress={() =>
                    onRetryWidget(summary.id as DashboardWidgetId)
                  }
                />
              </View>
            </Card>
          ) : (
            <Card>
              {summary.lines.map((line) => (
                <Text
                  key={line}
                  className="py-1 text-base text-foreground"
                >
                  {line}
                </Text>
              ))}
            </Card>
          )}
        </View>
      ))}

      {/* Activity feed: recent_activity widget only, grouped by date. */}
      {activity ? (
        <View className="gap-3">
          <SectionHeader title={copy.activityTitle} />
          {activity.status === 'loading' ? (
            <SkeletonCard />
          ) : activity.status === 'error' ? (
            <Card>
              <Text className="text-sm text-destructive">
                {copy.widgetError}
              </Text>
              <View className="mt-3">
                <Button
                  label={copy.retryLabel}
                  variant="secondary"
                  size="sm"
                  onPress={() => onRetryWidget('recent_activity')}
                />
              </View>
            </Card>
          ) : activity.sections.length === 0 ? (
            <EmptyState title={copy.activityEmptyTitle} />
          ) : (
            <ActivityFeedList
              sections={activity.sections}
              hasMore={activity.hasMore}
              isLoadingMore={activity.isLoadingMore}
              loadMoreLabel={activity.loadMoreLabel}
              onLoadMore={activity.onLoadMore}
              onOpenActivity={onOpenActivity}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}
