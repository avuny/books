/**
 * Sales orders list. Container + pure view, dashboard-module pattern.
 * Status filter, search, pull-to-refresh, offset pagination.
 *
 * Data: GET /organizations/{orgId}/sales-orders (status, search,
 * page). The list shows server orders only; a draft created offline
 * appears here once its outbox entry replays (the local draft row
 * has no number yet and is not listed — see TODO.md).
 */
import { useCallback, useState, type ReactNode } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type {
  SalesOrderListItemDto,
  SalesOrderStatus,
} from '@avuny/contracts/sales-order';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  Button,
  EmptyState,
  ErrorState,
  FilterChips,
  ListRow,
  Screen,
  SearchBar,
  SkeletonCard,
} from '../../../design-system';
import { formatDate, formatMinorMoney } from '../../../lib/money';
import { useSalesOrders } from '../sales-order-api';

const PAGE_SIZE = 20;

const STATUS_OPTIONS: (SalesOrderStatus | 'all')[] = [
  'all',
  'DRAFT',
  'CONFIRMED',
  'CLOSED',
  'CANCELLED',
];

export interface SalesOrderListProps {
  /** Header trailing slot (the tabs route passes the More action). */
  headerAction?: ReactNode;
  orgId?: string;
  partyId?: string;
  onSelectOrder?: (order: SalesOrderListItemDto) => void;
  onCreate?: () => void;
}

export interface SalesOrderListCopy {
  title: string;
  description: string;
  searchPlaceholder: string;
  allLabel: string;
  statusLabels: Record<string, string>;
  createLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  previousLabel: string;
  nextLabel: string;
  summary: string;
  retryLabel: string;
  errorMessage: string;
}

export interface SalesOrderListRow {
  order: SalesOrderListItemDto;
  title: string;
  subtitle: string;
  value: string;
  status: string;
  statusLabel: string;
}

export function SalesOrderListView({
  headerAction,
  copy,
  rows,
  isLoading,
  isError,
  status,
  onSelectStatus,
  search,
  onSearchChange,
  onSubmitSearch,
  page,
  pageCount,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  refreshing,
  onRefresh,
  onSelectOrder,
  onCreate,
  onRetry,
}: {
  copy: SalesOrderListCopy;
  rows: SalesOrderListRow[];
  isLoading: boolean;
  isError: boolean;
  status: SalesOrderStatus | 'all';
  onSelectStatus: (status: SalesOrderStatus | 'all') => void;
  search: string;
  onSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  page: number;
  pageCount: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectOrder?: (order: SalesOrderListItemDto) => void;
  onCreate?: () => void;
  onRetry: () => void;
  /** Header trailing slot (the route passes the More action). */
  headerAction?: ReactNode;
}) {
  return (
    <Screen
      testID="sales-order-list-screen"
      scrollable={false}
      header={
        <AppHeader
          title={copy.title}
          subtitle={copy.description}
          actions={headerAction}
        />
      }
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View className="gap-3 pb-6">
        <SearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder={copy.searchPlaceholder}
          onSubmitEditing={onSubmitSearch}
          testID="sales-order-search"
        />
        <FilterChips
          options={STATUS_OPTIONS.map((s) => ({
            value: s,
            label: s === 'all' ? copy.allLabel : (copy.statusLabels[s] ?? s),
          }))}
          selectedValue={status}
          onSelect={(value) =>
            onSelectStatus((value ?? 'all') as SalesOrderStatus | 'all')
          }
          testID="sales-order-status-filter"
        />
        {onCreate ? (
          <Button
            label={copy.createLabel}
            onPress={onCreate}
            testID="sales-order-create-button"
          />
        ) : null}
        {isLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : isError ? (
          <ErrorState
            message={copy.errorMessage}
            retryLabel={copy.retryLabel}
            onRetry={onRetry}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title={copy.emptyTitle}
            description={copy.emptyDescription}
            actionLabel={onCreate ? copy.createLabel : undefined}
            onActionPress={onCreate}
          />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(row) => row.order.id}
            scrollEnabled={false}
            renderItem={({ item: row }) => (
              <ListRow
                title={row.title}
                subtitle={row.subtitle}
                value={row.value}
                status={row.status}
                statusLabel={row.statusLabel}
                onPress={
                  onSelectOrder ? () => onSelectOrder(row.order) : undefined
                }
                testID={`sales-order-row-${row.order.id}`}
              />
            )}
          />
        )}
        {!isLoading && !isError && rows.length > 0 ? (
          <View className="flex-row items-center justify-between gap-2 pt-2">
            <Button
              label={copy.previousLabel}
              variant="secondary"
              size="sm"
              disabled={!hasPrevious}
              onPress={onPrevious}
            />
            <Button
              label={copy.nextLabel}
              variant="secondary"
              size="sm"
              disabled={!hasNext}
              onPress={onNext}
            />
          </View>
        ) : null}
        {!isLoading && !isError && pageCount > 0 ? (
          <Text className="pt-1 text-center text-sm text-muted-foreground">
            {copy.summary}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

export function SalesOrderList({
  headerAction,
  orgId: orgIdProp,
  partyId,
  onSelectOrder,
  onCreate,
}: SalesOrderListProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [status, setStatus] = useState<SalesOrderStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);

  const query = useSalesOrders(
    effectiveOrgId ?? '',
    {
      page,
      pageSize: PAGE_SIZE,
      search: submittedSearch || undefined,
      status: status === 'all' ? undefined : status,
      partyId,
    },
    { enabled: effectiveOrgId !== null },
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.refetch]);

  const resetPage = useCallback(() => setPage(1), []);
  const handleSelectStatus = useCallback(
    (next: SalesOrderStatus | 'all') => {
      setStatus(next);
      resetPage();
    },
    [resetPage],
  );
  const handleSubmitSearch = useCallback(() => {
    setSubmittedSearch(search.trim());
    resetPage();
  }, [search, resetPage]);

  const copy: SalesOrderListCopy = {
    title: t('sales-order:list.title'),
    description: t('sales-order:list.description'),
    searchPlaceholder: t('sales-order:list.searchPlaceholder'),
    allLabel: t('sales-order:scopes.all'),
    statusLabels: {
      DRAFT: t('sales-order:scopes.DRAFT'),
      CONFIRMED: t('sales-order:scopes.CONFIRMED'),
      CLOSED: t('sales-order:scopes.CLOSED'),
      CANCELLED: t('sales-order:scopes.CANCELLED'),
    },
    createLabel: t('sales-order:list.newButton'),
    emptyTitle: t('sales-order:empty.title'),
    emptyDescription: t('sales-order:empty.description'),
    previousLabel: t('party:pagination.previous'),
    nextLabel: t('party:pagination.next'),
    summary: '',
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="sales-order-list-screen">
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="sales-order-list-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);
  copy.summary = t('sales-order:pagination.showing')
    .replace('{from}', String(from))
    .replace('{to}', String(to))
    .replace('{total}', String(total));

  const rows: SalesOrderListRow[] = (query.data?.items ?? []).map((order) => {
    const subtitle = [order.partyName, formatDate(order.orderDate, locale)]
      .filter(Boolean)
      .join(' · ');
    return {
      order,
      title: order.number,
      subtitle,
      value: formatMinorMoney(order.totalAmount, order.currency, locale),
      status: order.status,
      statusLabel: copy.statusLabels[order.status] ?? order.status,
    };
  });

  return (
    <SalesOrderListView
      headerAction={headerAction}
      copy={copy}
      rows={rows}
      isLoading={query.isPending}
      isError={query.isError}
      status={status}
      onSelectStatus={handleSelectStatus}
      search={search}
      onSearchChange={setSearch}
      onSubmitSearch={handleSubmitSearch}
      page={page}
      pageCount={pageCount}
      hasPrevious={page > 1}
      hasNext={page < pageCount}
      onPrevious={() => setPage((p) => Math.max(1, p - 1))}
      onNext={() => setPage((p) => Math.min(pageCount, p + 1))}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      onSelectOrder={onSelectOrder}
      onCreate={onCreate}
      onRetry={() => void query.refetch()}
    />
  );
}
