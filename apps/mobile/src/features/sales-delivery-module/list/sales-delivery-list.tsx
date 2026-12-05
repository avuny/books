/**
 * Sales deliveries list (per sales order). Container + pure view,
 * dashboard-module pattern. Pull-to-refresh.
 *
 * There is no top-level deliveries list endpoint: deliveries are
 * always listed per sales order
 * (GET /organizations/{orgId}/sales-orders/{id}/deliveries).
 * Delivery is NOT sync-writable, so this is online reads only.
 */
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { SalesDeliveryDto } from '@avuny/contracts/sales-delivery';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SkeletonCard,
} from '../../../design-system';
import { formatDate, formatMinorMoney } from '../../../lib/money';
import { useSalesDeliveries } from '../sales-delivery-api';

export interface SalesDeliveryListProps {
  orgId?: string;
  orderId: string;
  onSelectDelivery?: (delivery: SalesDeliveryDto) => void;
}

export interface SalesDeliveryListCopy {
  title: string;
  emptyTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export interface SalesDeliveryListRow {
  delivery: SalesDeliveryDto;
  title: string;
  subtitle: string;
  value: string;
  status: string;
  statusLabel: string;
}

export function SalesDeliveryListView({
  copy,
  rows,
  isLoading,
  isError,
  refreshing,
  onRefresh,
  onSelectDelivery,
  onRetry,
}: {
  copy: SalesDeliveryListCopy;
  rows: SalesDeliveryListRow[];
  isLoading: boolean;
  isError: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectDelivery?: (delivery: SalesDeliveryDto) => void;
  onRetry: () => void;
}) {
  return (
    <Screen
      testID="sales-delivery-list-screen"
      scrollable={false}
      header={<AppHeader title={copy.title} />}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View className="gap-3 pb-6">
        {isLoading ? (
          <>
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
            keyExtractor={(row) => row.delivery.id}
            scrollEnabled={false}
            renderItem={({ item: row }) => (
              <ListRow
                title={row.title}
                subtitle={row.subtitle}
                value={row.value}
                status={row.status}
                statusLabel={row.statusLabel}
                onPress={
                  onSelectDelivery
                    ? () => onSelectDelivery(row.delivery)
                    : undefined
                }
                testID={`sales-delivery-row-${row.delivery.id}`}
              />
            )}
          />
        )}
      </View>
    </Screen>
  );
}

export function SalesDeliveryList({
  orgId: orgIdProp,
  orderId,
  onSelectDelivery,
}: SalesDeliveryListProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [refreshing, setRefreshing] = useState(false);

  const query = useSalesDeliveries(effectiveOrgId ?? '', orderId, {
    enabled: effectiveOrgId !== null,
  });

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.refetch]);

  const copy: SalesDeliveryListCopy = {
    title: t('sales-delivery:ui.title'),
    emptyTitle: t('sales-delivery:ui.none'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="sales-delivery-list-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="sales-delivery-list-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const rows: SalesDeliveryListRow[] = (query.data?.items ?? []).map(
    (delivery) => ({
      delivery,
      title: delivery.number,
      subtitle: formatDate(delivery.deliveryDate, locale),
      value: formatMinorMoney(delivery.totalCost, delivery.currency, locale),
      status: delivery.status,
      statusLabel: t(`sales-delivery:labels.status.${delivery.status}`),
    }),
  );

  return (
    <SalesDeliveryListView
      copy={copy}
      rows={rows}
      isLoading={query.isPending}
      isError={query.isError}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      onSelectDelivery={onSelectDelivery}
      onRetry={() => void query.refetch()}
    />
  );
}
