/**
 * Sales invoices list. Container + pure view, dashboard-module
 * pattern. Status filter, client-side search, pull-to-refresh.
 *
 * The list endpoint has no pagination and no search parameter, so
 * search filters the returned DTOs client-side and the whole list
 * renders at once (see `filterInvoicesBySearch`). Rows show number,
 * customer, date, total, outstanding and the status badge.
 */
import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type {
  SalesInvoiceDto,
  SalesInvoiceStatus,
} from '@avuny/contracts/sales-invoice';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  FilterChips,
  ListRow,
  Screen,
  SearchBar,
  SkeletonCard,
} from '../../../design-system';
import { formatDate, formatMinorMoney } from '../../../lib/money';
import {
  filterInvoicesBySearch,
  useSalesInvoices,
} from '../sales-invoice-api';

const STATUS_OPTIONS: (SalesInvoiceStatus | 'all')[] = [
  'all',
  'DRAFT',
  'POSTED',
  'REVERSED',
];

export interface SalesInvoiceListProps {
  orgId?: string;
  partyId?: string;
  onSelectInvoice?: (invoice: SalesInvoiceDto) => void;
}

export interface SalesInvoiceListCopy {
  title: string;
  description: string;
  searchPlaceholder: string;
  allLabel: string;
  statusLabels: Record<string, string>;
  paymentStatusLabels: Record<string, string>;
  outstandingLabel: string;
  emptyTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export interface SalesInvoiceListRow {
  invoice: SalesInvoiceDto;
  title: string;
  subtitle: string;
  value: string;
  status: string;
  statusLabel: string;
}

export function SalesInvoiceListView({
  copy,
  rows,
  isLoading,
  isError,
  status,
  onSelectStatus,
  search,
  onSearchChange,
  refreshing,
  onRefresh,
  onSelectInvoice,
  onRetry,
}: {
  copy: SalesInvoiceListCopy;
  rows: SalesInvoiceListRow[];
  isLoading: boolean;
  isError: boolean;
  status: SalesInvoiceStatus | 'all';
  onSelectStatus: (status: SalesInvoiceStatus | 'all') => void;
  search: string;
  onSearchChange: (text: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectInvoice?: (invoice: SalesInvoiceDto) => void;
  onRetry: () => void;
}) {
  return (
    <Screen
      testID="sales-invoice-list-screen"
      scrollable={false}
      header={<AppHeader title={copy.title} subtitle={copy.description} />}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View className="gap-3 pb-6">
        <SearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder={copy.searchPlaceholder}
          testID="sales-invoice-search"
        />
        <FilterChips
          options={STATUS_OPTIONS.map((s) => ({
            value: s,
            label: s === 'all' ? copy.allLabel : (copy.statusLabels[s] ?? s),
          }))}
          selectedValue={status}
          onSelect={(value) =>
            onSelectStatus((value ?? 'all') as SalesInvoiceStatus | 'all')
          }
          testID="sales-invoice-status-filter"
        />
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
          <EmptyState title={copy.emptyTitle} />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(row) => row.invoice.id}
            scrollEnabled={false}
            renderItem={({ item: row }) => (
              <ListRow
                title={row.title}
                subtitle={row.subtitle}
                value={row.value}
                status={row.status}
                statusLabel={row.statusLabel}
                onPress={
                  onSelectInvoice
                    ? () => onSelectInvoice(row.invoice)
                    : undefined
                }
                testID={`sales-invoice-row-${row.invoice.id}`}
              />
            )}
          />
        )}
      </View>
    </Screen>
  );
}

export function SalesInvoiceList({
  orgId: orgIdProp,
  partyId,
  onSelectInvoice,
}: SalesInvoiceListProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<SalesInvoiceStatus | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const query = useSalesInvoices(
    effectiveOrgId ?? '',
    status === 'all' ? undefined : status,
    partyId,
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

  const copy: SalesInvoiceListCopy = {
    title: t('sales-invoice:ui.title'),
    description: t('sales-invoice:ui.description'),
    searchPlaceholder: t('common:placeholders.search'),
    allLabel: t('sales-invoice:ui.tabs.all'),
    statusLabels: {
      DRAFT: t('sales-invoice:ui.tabs.DRAFT'),
      POSTED: t('sales-invoice:ui.tabs.POSTED'),
      REVERSED: t('sales-invoice:ui.tabs.REVERSED'),
    },
    paymentStatusLabels: {
      UNPAID: t('sales-invoice:labels.paymentStatus.UNPAID'),
      PARTIALLY_PAID: t('sales-invoice:labels.paymentStatus.PARTIALLY_PAID'),
      PAID: t('sales-invoice:labels.paymentStatus.PAID'),
    },
    outstandingLabel: t('sales-invoice:ui.outstanding'),
    emptyTitle: t('sales-invoice:ui.none'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  const rows: SalesInvoiceListRow[] = useMemo(() => {
    const filtered = filterInvoicesBySearch(query.data?.items ?? [], search);
    return filtered.map((invoice) => {
      const paymentLabel = invoice.paymentStatus
        ? (copy.paymentStatusLabels[invoice.paymentStatus] ??
          invoice.paymentStatus)
        : null;
      const subtitle = [
        invoice.customerName,
        formatDate(invoice.invoiceDate, locale),
        paymentLabel,
        `${copy.outstandingLabel}: ${formatMinorMoney(invoice.outstandingAmount, invoice.currency, locale)}`,
      ]
        .filter(Boolean)
        .join(' · ');
      return {
        invoice,
        title: invoice.number,
        subtitle,
        value: formatMinorMoney(invoice.total, invoice.currency, locale),
        status: invoice.status,
        statusLabel: copy.statusLabels[invoice.status] ?? invoice.status,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, search, locale]);

  if (orgCtx.isLoading) {
    return (
      <Screen testID="sales-invoice-list-screen">
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="sales-invoice-list-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  return (
    <SalesInvoiceListView
      copy={copy}
      rows={rows}
      isLoading={query.isPending}
      isError={query.isError}
      status={status}
      onSelectStatus={setStatus}
      search={search}
      onSearchChange={setSearch}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      onSelectInvoice={onSelectInvoice}
      onRetry={() => void query.refetch()}
    />
  );
}
