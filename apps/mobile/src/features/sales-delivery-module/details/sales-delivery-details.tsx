/**
 * Sales delivery details. Container + pure view, dashboard-module
 * pattern. Lines, cost, carrier/tracking, lifecycle activity.
 * The container formats every value with the locale; the view only
 * renders. Activity is the DTO's own timestamps only (created /
 * posted / reversed / updated) — the activity-log module has no HTTP
 * routes (AUDIT.md gap 2).
 */
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { SalesDeliveryDto } from '@avuny/contracts/sales-delivery';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  Card,
  ErrorState,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import { formatDate, formatDateTime, formatMinorMoney } from '../../../lib/money';
import { useSalesDelivery } from '../sales-delivery-api';
import type { KeyValueRow } from '../../sales-order-module/details/sales-order-details';

export interface SalesDeliveryDetailsProps {
  orgId?: string;
  deliveryId: string;
  onBack?: () => void;
}

export interface SalesDeliveryDetailsCopy {
  title: string;
  backLabel: string;
  linesTitle: string;
  activityTitle: string;
  notFoundTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export interface SalesDeliveryLineRow {
  id: string;
  title: string;
  meta: string[];
}

export interface SalesDeliveryActivityEvent {
  label: string;
  detail: string;
}

export function SalesDeliveryDetailsView({
  copy,
  delivery,
  statusLabel,
  headerRows,
  lineRows,
  activity,
  onBack,
  onRetry,
  isLoading,
  isError,
}: {
  copy: SalesDeliveryDetailsCopy;
  delivery: SalesDeliveryDto | null;
  statusLabel: string;
  headerRows: KeyValueRow[];
  lineRows: SalesDeliveryLineRow[];
  activity: SalesDeliveryActivityEvent[];
  onBack?: () => void;
  onRetry: () => void;
  isLoading: boolean;
  isError: boolean;
}) {
  return (
    <Screen
      testID="sales-delivery-details-screen"
      header={
        <AppHeader
          title={delivery?.number ?? copy.title}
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
      ) : isError || !delivery ? (
        <ErrorState
          message={isError ? copy.errorMessage : copy.notFoundTitle}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <StatusBadge status={delivery.status} label={statusLabel} />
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
                    <Text className="text-sm font-medium text-foreground">
                      {line.title}
                    </Text>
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
        </View>
      )}
    </Screen>
  );
}

export function SalesDeliveryDetails({
  orgId: orgIdProp,
  deliveryId,
  onBack,
}: SalesDeliveryDetailsProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const query = useSalesDelivery(effectiveOrgId ?? '', deliveryId, {
    enabled: effectiveOrgId !== null,
  });

  const copy: SalesDeliveryDetailsCopy = {
    title: t('sales-delivery:ui.title'),
    backLabel: t('sales-invoice:ui.back'),
    // No `lines` key exists in the sales-delivery locale yet; the
    // fallback is listed in TODO.md as a contracts follow-up.
    linesTitle: t('sales-delivery:ui.lines'),
    activityTitle: t('activity:details.timelineTitle'),
    notFoundTitle: t('sales-delivery:errors.SALES_DELIVERY_NOT_FOUND'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="sales-delivery-details-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="sales-delivery-details-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const delivery = query.data ?? null;
  const money = (value: string): string =>
    delivery ? formatMinorMoney(value, delivery.currency, locale) : value;

  const headerRows: KeyValueRow[] = [];
  const lineRows: SalesDeliveryLineRow[] = [];
  const activity: SalesDeliveryActivityEvent[] = [];

  if (delivery) {
    const push = (label: string, value: string | null | undefined) => {
      if (value) headerRows.push({ label, value });
    };
    push(t('sales-delivery:ui.date'), formatDate(delivery.deliveryDate, locale));
    push(t('sales-invoice:ui.order'), delivery.salesOrderNumber ?? null);
    push(t('sales-invoice:ui.customer'), delivery.partyName ?? null);
    push(t('sales-delivery:ui.carrier'), delivery.carrier);
    push(t('sales-delivery:ui.tracking'), delivery.trackingNumber);
    push(t('sales-invoice:ui.notes'), delivery.notes);
    headerRows.push({
      label: t('sales-delivery:ui.cost'),
      value: money(delivery.totalCost),
    });

    for (const line of delivery.lines) {
      lineRows.push({
        id: line.id,
        title: line.itemName ?? line.descriptionSnapshot ?? line.itemId,
        meta: [
          `${line.quantity} ${line.unitSymbol ?? ''} · ${line.locationName ?? ''}`.trim(),
          ...(BigInt(line.costAmount) > 0n
            ? [`${t('sales-delivery:ui.cost')}: ${money(line.costAmount)}`]
            : []),
        ],
      });
    }

    activity.push({
      label: t('party:details.createdAt'),
      detail: formatDateTime(delivery.createdAt, locale),
    });
    if (delivery.postedAt) {
      activity.push({
        label: t('sales-delivery:labels.status.POSTED'),
        detail: formatDateTime(delivery.postedAt, locale),
      });
    }
    if (delivery.reversedAt) {
      activity.push({
        label: t('sales-delivery:labels.status.REVERSED'),
        detail:
          formatDateTime(delivery.reversedAt, locale) +
          (delivery.reverseReason ? ` · ${delivery.reverseReason}` : ''),
      });
    }
    if (delivery.updatedAt !== delivery.createdAt) {
      activity.push({
        label: t('party:details.updatedAt'),
        detail: formatDateTime(delivery.updatedAt, locale),
      });
    }
  }

  return (
    <SalesDeliveryDetailsView
      copy={copy}
      delivery={delivery}
      statusLabel={
        delivery ? t(`sales-delivery:labels.status.${delivery.status}`) : ''
      }
      headerRows={headerRows}
      lineRows={lineRows}
      activity={activity}
      onBack={onBack}
      onRetry={() => void query.refetch()}
      isLoading={query.isPending}
      isError={query.isError}
    />
  );
}
