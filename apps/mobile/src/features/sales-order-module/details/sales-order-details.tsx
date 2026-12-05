/**
 * Sales order details. Container + pure view, dashboard-module
 * pattern. Status badge, lines, totals, lifecycle activity and the
 * order's deliveries. The container formats every value with the
 * locale; the view only renders.
 *
 * Activity is NOT a feed: the activity-log module has no HTTP routes
 * (AUDIT.md gap 2). The timeline below is built only from the DTO's
 * own lifecycle timestamps (created / confirmed / closed /
 * cancelled / updated) — real data, nothing invented.
 */
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { SalesOrderDto } from '@avuny/contracts/sales-order';
import type { SalesDeliveryDto } from '@avuny/contracts/sales-delivery';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  Card,
  ErrorState,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import { formatDate, formatDateTime, formatMinorMoney } from '../../../lib/money';
import { useSalesOrder } from '../sales-order-api';
import { useSalesDeliveries } from '../../sales-delivery-module/sales-delivery-api';

export interface SalesOrderDetailsProps {
  orgId?: string;
  orderId: string;
  onBack?: () => void;
  onSelectDelivery?: (delivery: SalesDeliveryDto) => void;
}

export interface SalesOrderDetailsCopy {
  title: string;
  backLabel: string;
  linesTitle: string;
  activityTitle: string;
  deliveriesTitle: string;
  deliveriesEmpty: string;
  notFoundTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export interface KeyValueRow {
  label: string;
  value: string;
}

export interface SalesOrderLineRow {
  id: string;
  title: string;
  total: string;
  meta: string[];
}

export interface SalesOrderActivityEvent {
  label: string;
  detail: string;
}

export interface SalesOrderDeliveryRow {
  delivery: SalesDeliveryDto;
  title: string;
  subtitle: string;
  status: string;
  statusLabel: string;
}

export function SalesOrderDetailsView({
  copy,
  order,
  statusLabel,
  headerRows,
  lineRows,
  totalRows,
  activity,
  deliveryRows,
  deliveriesLoading,
  onBack,
  onSelectDelivery,
  onRetry,
  isLoading,
  isError,
}: {
  copy: SalesOrderDetailsCopy;
  order: SalesOrderDto | null;
  statusLabel: string;
  headerRows: KeyValueRow[];
  lineRows: SalesOrderLineRow[];
  totalRows: KeyValueRow[];
  activity: SalesOrderActivityEvent[];
  deliveryRows: SalesOrderDeliveryRow[];
  deliveriesLoading: boolean;
  onBack?: () => void;
  onSelectDelivery?: (delivery: SalesDeliveryDto) => void;
  onRetry: () => void;
  isLoading: boolean;
  isError: boolean;
}) {
  return (
    <Screen
      testID="sales-order-details-screen"
      header={
        <AppHeader
          title={order?.number ?? copy.title}
          onBack={onBack}
          backLabel={copy.backLabel}
        />
      }
    >
      {isLoading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : isError || !order ? (
        <ErrorState
          message={isError ? copy.errorMessage : copy.notFoundTitle}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <StatusBadge status={order.status} label={statusLabel} />
              {headerRows.map(({ label, value }) => (
                <View key={label} className="flex-row justify-between gap-2">
                  <Text className="text-sm text-muted-foreground">{label}</Text>
                  <Text className="flex-1 text-end text-sm text-foreground">
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <View className="gap-2">
            <SectionHeader title={copy.linesTitle} />
            <Card>
              <View className="gap-3">
                {lineRows.map((line) => (
                  <View key={line.id} className="gap-1">
                    <View className="flex-row justify-between gap-2">
                      <Text className="flex-1 text-sm font-medium text-foreground">
                        {line.title}
                      </Text>
                      <Text className="text-sm tabular-nums text-foreground">
                        {line.total}
                      </Text>
                    </View>
                    {line.meta.map((m) => (
                      <Text key={m} className="text-sm text-muted-foreground">
                        {m}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </Card>
          </View>

          <Card>
            <View className="gap-2">
              {totalRows.map(({ label, value }) => (
                <View key={label} className="flex-row justify-between gap-2">
                  <Text className="text-sm text-muted-foreground">{label}</Text>
                  <Text className="text-sm tabular-nums text-foreground">
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <View className="gap-2">
            <SectionHeader title={copy.activityTitle} />
            <Card>
              <View className="gap-2">
                {activity.map((event) => (
                  <View
                    key={`${event.label}-${event.detail}`}
                    className="flex-row justify-between gap-2"
                  >
                    <Text className="text-sm text-muted-foreground">
                      {event.label}
                    </Text>
                    <Text className="flex-1 text-end text-sm text-foreground">
                      {event.detail}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          </View>

          <View className="gap-2">
            <SectionHeader title={copy.deliveriesTitle} />
            {deliveriesLoading ? (
              <SkeletonCard />
            ) : deliveryRows.length === 0 ? (
              <Text className="text-sm text-muted-foreground">
                {copy.deliveriesEmpty}
              </Text>
            ) : (
              <Card>
                <View className="gap-1">
                  {deliveryRows.map((row) => (
                    <ListRow
                      key={row.delivery.id}
                      title={row.title}
                      subtitle={row.subtitle}
                      status={row.status}
                      statusLabel={row.statusLabel}
                      onPress={
                        onSelectDelivery
                          ? () => onSelectDelivery(row.delivery)
                          : undefined
                      }
                    />
                  ))}
                </View>
              </Card>
            )}
          </View>
        </View>
      )}
    </Screen>
  );
}

export function SalesOrderDetails({
  orgId: orgIdProp,
  orderId,
  onBack,
  onSelectDelivery,
}: SalesOrderDetailsProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const query = useSalesOrder(effectiveOrgId ?? '', orderId, {
    enabled: effectiveOrgId !== null,
  });
  const deliveriesQuery = useSalesDeliveries(effectiveOrgId ?? '', orderId, {
    enabled: effectiveOrgId !== null,
  });

  const copy: SalesOrderDetailsCopy = {
    title: t('sales-order:details.title'),
    backLabel: t('sales-order:actions.back'),
    linesTitle: t('sales-order:details.lines'),
    activityTitle: t('activity:details.timelineTitle'),
    deliveriesTitle: t('sales-delivery:ui.title'),
    deliveriesEmpty: t('sales-delivery:ui.none'),
    notFoundTitle: t('sales-order:details.notFound'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="sales-order-details-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="sales-order-details-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const order = query.data ?? null;
  const money = (value: string): string =>
    order ? formatMinorMoney(value, order.currency, locale) : value;

  const headerRows: KeyValueRow[] = [];
  const lineRows: SalesOrderLineRow[] = [];
  const totalRows: KeyValueRow[] = [];
  const activity: SalesOrderActivityEvent[] = [];
  const deliveryRows: SalesOrderDeliveryRow[] = [];

  if (order) {
    const push = (label: string, value: string | null | undefined) => {
      if (value) headerRows.push({ label, value });
    };
    push(t('sales-order:details.customer'), order.partyName ?? null);
    push(t('sales-order:details.orderDate'), formatDate(order.orderDate, locale));
    push(
      t('sales-order:details.expectedDelivery'),
      order.requestedDeliveryDate
        ? formatDate(order.requestedDeliveryDate, locale)
        : null,
    );
    push(t('sales-order:details.paymentTerm'), order.paymentTermName);
    push(t('sales-order:details.warehouse'), order.warehouseName ?? null);
    push(t('sales-order:details.customerReference'), order.customerReference);
    push(t('sales-order:details.notes'), order.notes);
    push(t('sales-order:details.closeReason'), order.closeReason);

    for (const line of order.lines) {
      const meta: string[] = [
        `${line.orderedQty} ${line.unitSymbol ?? ''} · ${money(line.unitPrice)}`.trim(),
      ];
      if (line.discountRateBps > 0 || BigInt(line.discountAmount) > 0n) {
        meta.push(
          `${t('sales-order:details.discountRate')}: ${line.discountRateBps / 100}%`,
        );
      }
      if (line.taxRateBps > 0) {
        meta.push(
          `${t('sales-order:details.taxRate')}: ${line.taxRateBps / 100}%`,
        );
      }
      lineRows.push({
        id: line.id,
        title: line.itemName ?? line.description ?? line.itemId,
        total: money(line.lineTotalAmount),
        meta,
      });
    }

    totalRows.push(
      { label: t('sales-order:details.subtotal'), value: money(order.subtotalAmount) },
      { label: t('sales-order:details.discount'), value: money(order.discountAmount) },
      { label: t('sales-order:details.tax'), value: money(order.taxAmount) },
      { label: t('sales-order:details.total'), value: money(order.totalAmount) },
    );

    activity.push({
      label: t('party:details.createdAt'),
      detail:
        formatDateTime(order.createdAt, locale) +
        (order.createdByName ? ` · ${order.createdByName}` : ''),
    });
    if (order.confirmedAt) {
      activity.push({
        label: t('sales-order:scopes.CONFIRMED'),
        detail: formatDateTime(order.confirmedAt, locale),
      });
    }
    if (order.closedAt) {
      activity.push({
        label: t('sales-order:scopes.CLOSED'),
        detail: formatDateTime(order.closedAt, locale),
      });
    }
    if (order.cancelledAt) {
      activity.push({
        label: t('sales-order:scopes.CANCELLED'),
        detail: formatDateTime(order.cancelledAt, locale),
      });
    }
    if (order.updatedAt !== order.createdAt) {
      activity.push({
        label: t('party:details.updatedAt'),
        detail: formatDateTime(order.updatedAt, locale),
      });
    }

    for (const delivery of deliveriesQuery.data?.items ?? []) {
      deliveryRows.push({
        delivery,
        title: delivery.number,
        subtitle: formatDate(delivery.deliveryDate, locale),
        status: delivery.status,
        statusLabel: t(`sales-delivery:labels.status.${delivery.status}`),
      });
    }
  }

  return (
    <SalesOrderDetailsView
      copy={copy}
      order={order}
      statusLabel={
        order ? t(`sales-order:labels.status.${order.status}`) : ''
      }
      headerRows={headerRows}
      lineRows={lineRows}
      totalRows={totalRows}
      activity={activity}
      deliveryRows={deliveryRows}
      deliveriesLoading={deliveriesQuery.isPending}
      onBack={onBack}
      onSelectDelivery={onSelectDelivery}
      onRetry={() => void query.refetch()}
      isLoading={query.isPending}
      isError={query.isError}
    />
  );
}
