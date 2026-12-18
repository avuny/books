import { Text, View } from 'react-native';
import {
  AppHeader,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import type { VendorBillStatus } from '../types';

export interface VendorBillLineRow {
  id: string;
  title: string;
  subtitle: string;
  total: string;
}

export interface VendorBillPaymentRow {
  id: string;
  number: string;
  date: string;
  methodLabel: string;
  allocated: string;
  status: string;
  statusLabel: string;
}

export interface VendorBillDetailsCopy {
  title: string;
  notFound: string;
  backLabel: string;
  errorMessage: string;
  retryLabel: string;
  supplierLabel: string;
  invoiceNumberLabel: string;
  invoiceDateLabel: string;
  dueDateLabel: string;
  paymentTermLabel: string;
  notesLabel: string;
  amountsTitle: string;
  subtotalLabel: string;
  taxLabel: string;
  totalLabel: string;
  receivedValueLabel: string;
  varianceLabel: string;
  paidLabel: string;
  creditedLabel: string;
  outstandingLabel: string;
  paymentStatusLabel: string;
  linesTitle: string;
  paymentsTitle: string;
  paymentsDescription: string;
  paymentsEmpty: string;
  recordPaymentLabel: string;
  reversedLabel: string;
}

export interface VendorBillDetailsViewProps {
  copy: VendorBillDetailsCopy;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onBack: () => void;
  /** Null when the bill was not found. */
  bill: {
    number: string;
    supplierName: string;
    supplierInvoiceNumber: string | null;
    invoiceDate: string;
    dueDate: string;
    paymentTermName: string | null;
    notes: string | null;
    status: VendorBillStatus;
    statusLabel: string;
    subtotal: string;
    tax: string;
    total: string;
    receivedValue: string;
    variance: string;
    paid: string;
    credited: string;
    outstanding: string;
    paymentStatus: string | null;
    paymentStatusLabel: string | null;
    reversedReason: string | null;
    lines: readonly VendorBillLineRow[];
  } | null;
  paymentsLoading: boolean;
  payments: readonly VendorBillPaymentRow[];
  onRecordPayment: () => void;
  onOpenPayment?: (paymentId: string) => void;
}

/**
 * Pure view: one vendor bill — header, amounts, lines, and the payments
 * applied to it. No hooks, no navigation.
 */
export function VendorBillDetailsView({
  copy,
  loading,
  error,
  onRetry,
  onBack,
  bill,
  paymentsLoading,
  payments,
  onRecordPayment,
  onOpenPayment,
}: VendorBillDetailsViewProps) {
  return (
    <Screen
      header={
        <AppHeader
          title={bill ? bill.number : copy.title}
          onBack={onBack}
          backLabel={copy.backLabel}
        />
      }
    >
      {loading ? (
        <View className="gap-2">
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : error ? (
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : !bill ? (
        <EmptyState title={copy.notFound} />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-base font-semibold text-foreground">
                  {bill.supplierName}
                </Text>
                <StatusBadge status={bill.status} label={bill.statusLabel} />
              </View>
              <DetailLine label={copy.invoiceNumberLabel} value={bill.supplierInvoiceNumber} />
              <DetailLine label={copy.invoiceDateLabel} value={bill.invoiceDate} />
              <DetailLine label={copy.dueDateLabel} value={bill.dueDate} />
              <DetailLine label={copy.paymentTermLabel} value={bill.paymentTermName} />
              <DetailLine label={copy.notesLabel} value={bill.notes} />
              {bill.reversedReason ? (
                <Text className="text-sm text-destructive">{bill.reversedReason}</Text>
              ) : null}
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.amountsTitle} />
            <View className="mt-2 gap-1.5">
              <AmountLine label={copy.subtotalLabel} value={bill.subtotal} />
              <AmountLine label={copy.taxLabel} value={bill.tax} />
              <AmountLine label={copy.totalLabel} value={bill.total} strong />
              <AmountLine label={copy.receivedValueLabel} value={bill.receivedValue} />
              <AmountLine label={copy.varianceLabel} value={bill.variance} />
              <AmountLine label={copy.paidLabel} value={bill.paid} />
              <AmountLine label={copy.creditedLabel} value={bill.credited} />
              <AmountLine label={copy.outstandingLabel} value={bill.outstanding} strong />
              {bill.paymentStatus && bill.paymentStatusLabel ? (
                <View className="flex-row items-center justify-between pt-1">
                  <Text className="text-sm text-muted-foreground">
                    {copy.paymentStatusLabel}
                  </Text>
                  <StatusBadge status={bill.paymentStatus} label={bill.paymentStatusLabel} />
                </View>
              ) : null}
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.linesTitle} />
            <View className="mt-2">
              {bill.lines.map((line) => (
                <ListRow
                  key={line.id}
                  title={line.title}
                  subtitle={line.subtitle}
                  value={line.total}
                />
              ))}
            </View>
          </Card>

          <Card>
            <SectionHeader
              title={copy.paymentsTitle}
              subtitle={copy.paymentsDescription}
              actionLabel={copy.recordPaymentLabel}
              onActionPress={onRecordPayment}
            />
            <View className="mt-2">
              {paymentsLoading ? (
                <SkeletonCard />
              ) : payments.length === 0 ? (
                <Text className="py-2 text-sm text-muted-foreground">
                  {copy.paymentsEmpty}
                </Text>
              ) : (
                payments.map((payment) => (
                  <ListRow
                    key={payment.id}
                    title={payment.number}
                    subtitle={`${payment.date} · ${payment.methodLabel}`}
                    value={payment.allocated}
                    status={payment.status}
                    statusLabel={payment.statusLabel}
                    onPress={
                      onOpenPayment ? () => onOpenPayment(payment.id) : undefined
                    }
                  />
                ))
              )}
            </View>
          </Card>

          <Button
            label={copy.recordPaymentLabel}
            variant="secondary"
            onPress={onRecordPayment}
          />
        </View>
      )}
    </Screen>
  );
}

function DetailLine({ label, value }: { label: string; value: string | null }) {
  if (value === null || value === '') return null;
  return (
    <View className="flex-row items-start justify-between gap-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-end text-sm text-foreground">{value}</Text>
    </View>
  );
}

function AmountLine({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text
        className={`text-sm tabular-nums text-foreground ${strong ? 'font-semibold' : ''}`}
      >
        {value}
      </Text>
    </View>
  );
}
