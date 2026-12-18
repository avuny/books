/**
 * Sales invoice details. Container + pure view, dashboard-module
 * pattern. Lines, subtotal/tax/discounts/total, paid/outstanding,
 * payments and lifecycle activity. The container formats every value
 * with the locale; the view only renders.
 *
 * Activity is NOT a feed: the activity-log module has no HTTP routes
 * (AUDIT.md gap 2). The timeline is built only from the DTO's own
 * timestamps (created / posted / reversed / updated).
 *
 * Payments are the POSTED allocations on this invoice (see
 * `useInvoicePayments`): a payment spanning several invoices
 * contributes only its allocation here.
 */
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { SalesInvoiceDto } from '@avuny/contracts/sales-invoice';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  AppHeader,
  Button,
  Card,
  ErrorState,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import { formatDate, formatDateTime, formatMinorMoney } from '../../../lib/money';
import { useInvoicePayments, useSalesInvoice } from '../sales-invoice-api';
import type { KeyValueRow } from '../../sales-order-module/details/sales-order-details';

export interface SalesInvoiceDetailsProps {
  orgId?: string;
  invoiceId: string;
  onBack?: () => void;
  /** Record-payment tap. The route decides the destination (the
   * record screen, prefilled with this invoice). */
  onRecordPayment?: (invoiceId: string) => void;
}

export interface SalesInvoiceDetailsCopy {
  title: string;
  backLabel: string;
  linesTitle: string;
  totalsTitle: string;
  paymentsTitle: string;
  paymentsEmpty: string;
  recordPaymentLabel: string;
  activityTitle: string;
  notFoundTitle: string;
  retryLabel: string;
  errorMessage: string;
}

export interface SalesInvoiceLineRow {
  id: string;
  title: string;
  total: string;
  meta: string[];
}

export interface SalesInvoicePaymentRow {
  id: string;
  title: string;
  subtitle: string;
  value: string;
}

export interface SalesInvoiceActivityEvent {
  label: string;
  detail: string;
}

export function SalesInvoiceDetailsView({
  copy,
  invoice,
  statusLabel,
  paymentStatusLabel,
  headerRows,
  lineRows,
  totalRows,
  paymentRows,
  paymentsLoading,
  activity,
  onBack,
  onRetry,
  onRecordPayment,
  canRecordPayment,
  isLoading,
  isError,
}: {
  copy: SalesInvoiceDetailsCopy;
  invoice: SalesInvoiceDto | null;
  statusLabel: string;
  paymentStatusLabel: string | null;
  headerRows: KeyValueRow[];
  lineRows: SalesInvoiceLineRow[];
  totalRows: KeyValueRow[];
  paymentRows: SalesInvoicePaymentRow[];
  paymentsLoading: boolean;
  activity: SalesInvoiceActivityEvent[];
  onBack?: () => void;
  onRetry: () => void;
  onRecordPayment?: () => void;
  /**
   * True only for a POSTED invoice with an outstanding balance —
   * the record-payment flow only allocates against those, so the
   * button never opens a flow that cannot accept this invoice.
   */
  canRecordPayment: boolean;
  isLoading: boolean;
  isError: boolean;
}) {
  return (
    <Screen
      testID="sales-invoice-details-screen"
      header={
        <AppHeader
          title={invoice?.number ?? copy.title}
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
      ) : isError || !invoice ? (
        <ErrorState
          message={isError ? copy.errorMessage : copy.notFoundTitle}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row flex-wrap gap-2">
                <StatusBadge status={invoice.status} label={statusLabel} />
                {paymentStatusLabel ? (
                  <StatusBadge
                    status={invoice.paymentStatus ?? ''}
                    label={paymentStatusLabel}
                  />
                ) : null}
              </View>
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

          <View className="gap-2">
            <SectionHeader title={copy.totalsTitle} />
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
          </View>

          <View className="gap-2">
            <SectionHeader title={copy.paymentsTitle} />
            {paymentsLoading ? (
              <SkeletonCard />
            ) : paymentRows.length === 0 ? (
              <Text className="text-sm text-muted-foreground">
                {copy.paymentsEmpty}
              </Text>
            ) : (
              <Card>
                <View className="gap-3">
                  {paymentRows.map((row) => (
                    <View key={row.id} className="gap-1">
                      <View className="flex-row justify-between gap-2">
                        <Text className="flex-1 text-sm font-medium text-foreground">
                          {row.title}
                        </Text>
                        <Text className="text-sm tabular-nums text-foreground">
                          {row.value}
                        </Text>
                      </View>
                      <Text className="text-sm text-muted-foreground">
                        {row.subtitle}
                      </Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}
          </View>

          {canRecordPayment && onRecordPayment ? (
            <Button
              label={copy.recordPaymentLabel}
              variant="secondary"
              onPress={onRecordPayment}
              testID="sales-invoice-record-payment"
            />
          ) : null}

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

export function SalesInvoiceDetails({
  orgId: orgIdProp,
  invoiceId,
  onBack,
  onRecordPayment,
}: SalesInvoiceDetailsProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const query = useSalesInvoice(effectiveOrgId ?? '', invoiceId, {
    enabled: effectiveOrgId !== null,
  });
  const invoice = query.data ?? null;
  const paymentsQuery = useInvoicePayments(
    effectiveOrgId ?? '',
    invoice?.partyId ?? null,
    invoiceId,
    { enabled: effectiveOrgId !== null && invoice !== null },
  );

  const copy: SalesInvoiceDetailsCopy = {
    title: t('sales-invoice:ui.title'),
    backLabel: t('sales-invoice:ui.back'),
    linesTitle: t('sales-invoice:ui.lines'),
    totalsTitle: t('sales-invoice:ui.total'),
    paymentsTitle: t('sales-invoice:ui.payment'),
    paymentsEmpty: t('customer-payment:ui.none'),
    recordPaymentLabel: t('customer-payment:ui.dialog.open'),
    activityTitle: t('activity:details.timelineTitle'),
    notFoundTitle: t('sales-invoice:ui.notFound'),
    retryLabel: t('dashboard:ui.retry'),
    errorMessage: t('common:alertMsgs.unknownError'),
  };

  if (orgCtx.isLoading) {
    return (
      <Screen testID="sales-invoice-details-screen">
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="sales-invoice-details-screen">
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={() => orgCtx.refetch()}
        />
      </Screen>
    );
  }

  const money = (value: string): string =>
    invoice ? formatMinorMoney(value, invoice.currency, locale) : value;

  const headerRows: KeyValueRow[] = [];
  const lineRows: SalesInvoiceLineRow[] = [];
  const totalRows: KeyValueRow[] = [];
  const paymentRows: SalesInvoicePaymentRow[] = [];
  const activity: SalesInvoiceActivityEvent[] = [];

  if (invoice) {
    const push = (label: string, value: string | null | undefined) => {
      if (value) headerRows.push({ label, value });
    };
    push(t('sales-invoice:ui.customer'), invoice.customerName);
    push(t('sales-invoice:ui.order'), invoice.salesOrderNumber ?? null);
    push(t('sales-invoice:ui.invoiceDate'), formatDate(invoice.invoiceDate, locale));
    push(t('sales-invoice:ui.dueDate'), formatDate(invoice.dueDate, locale));
    push(t('sales-invoice:ui.paymentTerm'), invoice.paymentTermName);
    push(t('sales-invoice:ui.notes'), invoice.notes);

    for (const line of invoice.lines) {
      lineRows.push({
        id: line.id,
        title: line.itemName ?? line.description ?? line.itemId,
        total: money(line.lineTotal),
        meta: [
          `${line.quantity} ${line.unitSymbol ?? ''} · ${money(line.unitPrice)}`.trim(),
          ...(line.taxRateBps > 0
            ? [
                `${t('sales-invoice:ui.tax')}: ${line.taxRateBps / 100}%`,
              ]
            : []),
        ],
      });
    }

    totalRows.push(
      { label: t('sales-invoice:ui.subtotal'), value: money(invoice.subtotal) },
      { label: t('sales-invoice:ui.discount'), value: money(invoice.discountAmount) },
      { label: t('sales-invoice:ui.tax'), value: money(invoice.taxAmount) },
      { label: t('sales-invoice:ui.total'), value: money(invoice.total) },
      { label: t('sales-invoice:ui.paid'), value: money(invoice.paidAmount) },
      // No `credited` key exists in the sales-invoice locale yet; the
      // fallback is listed in TODO.md as a contracts follow-up.
      { label: t('sales-invoice:ui.credited'), value: money(invoice.creditedAmount) },
      { label: t('sales-invoice:ui.outstanding'), value: money(invoice.outstandingAmount) },
    );

    for (const { payment, allocation } of paymentsQuery.data ?? []) {
      paymentRows.push({
        id: `${payment.id}:${allocation.id}`,
        title: payment.number,
        subtitle: [
          formatDate(payment.paymentDate, locale),
          t(`customer-payment:labels.method.${payment.method}`),
        ]
          .filter(Boolean)
          .join(' · '),
        value: money(allocation.amount),
      });
    }

    activity.push({
      label: t('party:details.createdAt'),
      detail: formatDateTime(invoice.createdAt, locale),
    });
    if (invoice.postedAt) {
      activity.push({
        label: t('sales-invoice:labels.status.POSTED'),
        detail: formatDateTime(invoice.postedAt, locale),
      });
    }
    if (invoice.reversedAt) {
      activity.push({
        label: t('sales-invoice:labels.status.REVERSED'),
        detail:
          formatDateTime(invoice.reversedAt, locale) +
          (invoice.reverseReason ? ` · ${invoice.reverseReason}` : ''),
      });
    }
    if (invoice.updatedAt !== invoice.createdAt) {
      activity.push({
        label: t('party:details.updatedAt'),
        detail: formatDateTime(invoice.updatedAt, locale),
      });
    }
  }

  return (
    <SalesInvoiceDetailsView
      copy={copy}
      invoice={invoice}
      statusLabel={
        invoice ? t(`sales-invoice:labels.status.${invoice.status}`) : ''
      }
      paymentStatusLabel={
        invoice?.paymentStatus
          ? t(`sales-invoice:labels.paymentStatus.${invoice.paymentStatus}`)
          : null
      }
      headerRows={headerRows}
      lineRows={lineRows}
      totalRows={totalRows}
      paymentRows={paymentRows}
      paymentsLoading={paymentsQuery.isPending}
      activity={activity}
      onBack={onBack}
      onRetry={() => void query.refetch()}
      onRecordPayment={
        onRecordPayment ? () => onRecordPayment(invoiceId) : undefined
      }
      canRecordPayment={
        invoice !== null &&
        invoice.status === 'POSTED' &&
        BigInt(invoice.outstandingAmount) > 0n
      }
      isLoading={query.isPending}
      isError={query.isError}
    />
  );
}
