/**
 * Customer payments (receipts) list. Container + pure view,
 * dashboard-module pattern. Status filter, client-side search,
 * pull-to-refresh.
 *
 * The list endpoint has no pagination and no search parameter, so
 * search filters the returned DTOs client-side and the whole list
 * renders at once (see `filterPaymentsBySearch`).
 */
import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type {
  CustomerPaymentDto,
  CustomerPaymentStatus,
} from '@avuny/contracts/customer-payment';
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
  filterPaymentsBySearch,
  useCustomerPayments,
} from '../customer-payment-api';

const STATUS_OPTIONS: (CustomerPaymentStatus | 'all')[] = [
  'all',
  'DRAFT',
  'POSTED',
  'REVERSED',
];

export interface CustomerPaymentListProps {
  orgId?: string;
  partyId?: string;
  onSelectPayment?: (payment: CustomerPaymentDto) => void;
  onRecord?: () => void;
}

export interface CustomerPaymentListCopy {
  title: string;
  description: string;
  searchPlaceholder: string;
  allLabel: string;
  statusLabels: Record<string, string>;
  methodLabels: Record<string, string>;
  recordLabel: string;
  emptyTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export interface CustomerPaymentListRow {
  payment: CustomerPaymentDto;
  title: string;
  subtitle: string;
  value: string;
  status: string;
  statusLabel: string;
}

export function CustomerPaymentListView({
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
  onSelectPayment,
  onRecord,
  onRetry,
}: {
  copy: CustomerPaymentListCopy;
  rows: CustomerPaymentListRow[];
  isLoading: boolean;
  isError: boolean;
  status: CustomerPaymentStatus | 'all';
  onSelectStatus: (status: CustomerPaymentStatus | 'all') => void;
  search: string;
  onSearchChange: (text: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectPayment?: (payment: CustomerPaymentDto) => void;
  onRecord?: () => void;
  onRetry: () => void;
}) {
  return (
    <Screen
      testID="customer-payment-list-screen"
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
          testID="customer-payment-search"
        />
        <FilterChips
          options={STATUS_OPTIONS.map((s) => ({
            value: s,
            label: s === 'all' ? copy.allLabel : (copy.statusLabels[s] ?? s),
          }))}
          selectedValue={status}
          onSelect={(value) =>
            onSelectStatus((value ?? 'all') as CustomerPaymentStatus | 'all')
          }
          testID="customer-payment-status-filter"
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
          <EmptyState
            title={copy.emptyTitle}
            actionLabel={onRecord ? copy.recordLabel : undefined}
            onActionPress={onRecord}
          />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(row) => row.payment.id}
            scrollEnabled={false}
            renderItem={({ item: row }) => (
              <ListRow
                title={row.title}
                subtitle={row.subtitle}
                value={row.value}
                status={row.status}
                statusLabel={row.statusLabel}
                onPress={
                  onSelectPayment
                    ? () => onSelectPayment(row.payment)
                    : undefined
                }
                testID={`customer-payment-row-${row.payment.id}`}
              />
            )}
          />
        )}
      </View>
    </Screen>
  );
}

export function CustomerPaymentList({
  orgId: orgIdProp,
  partyId,
  onSelectPayment,
  onRecord,
}: CustomerPaymentListProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CustomerPaymentStatus | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const query = useCustomerPayments(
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

  const copy: CustomerPaymentListCopy = {
    title: t('customer-payment:ui.title'),
    description: t('customer-payment:ui.description'),
    searchPlaceholder: t('common:placeholders.search'),
    allLabel: t('sales-invoice:ui.tabs.all'),
    statusLabels: {
      DRAFT: t('customer-payment:labels.status.DRAFT'),
      POSTED: t('customer-payment:labels.status.POSTED'),
      REVERSED: t('customer-payment:labels.status.REVERSED'),
    },
    methodLabels: {
      cash: t('customer-payment:labels.method.cash'),
      bank: t('customer-payment:labels.method.bank'),
    },
    recordLabel: t('customer-payment:ui.dialog.open'),
    emptyTitle: t('customer-payment:ui.none'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  const rows: CustomerPaymentListRow[] = useMemo(() => {
    const filtered = filterPaymentsBySearch(query.data?.items ?? [], search);
    return filtered.map((payment) => {
      const subtitle = [
        payment.partyName,
        formatDate(payment.paymentDate, locale),
        copy.methodLabels[payment.method] ?? payment.method,
      ]
        .filter(Boolean)
        .join(' · ');
      return {
        payment,
        title: payment.number,
        subtitle,
        value: formatMinorMoney(payment.amount, payment.currency, locale),
        status: payment.status,
        statusLabel: copy.statusLabels[payment.status] ?? payment.status,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, search, locale]);

  if (orgCtx.isLoading) {
    return (
      <Screen testID="customer-payment-list-screen">
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="customer-payment-list-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  return (
    <CustomerPaymentListView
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
      onSelectPayment={onSelectPayment}
      onRecord={onRecord}
      onRetry={() => void query.refetch()}
    />
  );
}
