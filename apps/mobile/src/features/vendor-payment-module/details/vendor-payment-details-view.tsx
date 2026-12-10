import { Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import type { VendorPaymentStatus } from '../types';

export interface VendorPaymentAllocationRow {
  id: string;
  billId: string;
  billNumber: string;
  amount: string;
}

export interface VendorPaymentDetailsCopy {
  title: string;
  notFound: string;
  backLabel: string;
  errorMessage: string;
  retryLabel: string;
  supplierLabel: string;
  dateLabel: string;
  methodLabel: string;
  referenceLabel: string;
  notesLabel: string;
  amountLabel: string;
  allocationsTitle: string;
  reversedLabel: string;
}

export interface VendorPaymentDetailsViewProps {
  copy: VendorPaymentDetailsCopy;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onBack: () => void;
  payment: {
    number: string;
    supplierName: string;
    paymentDate: string;
    methodLabel: string;
    referenceNumber: string | null;
    notes: string | null;
    amount: string;
    status: VendorPaymentStatus;
    statusLabel: string;
    reversedReason: string | null;
    allocations: readonly VendorPaymentAllocationRow[];
  } | null;
  onOpenBill?: (billId: string) => void;
}

/**
 * Pure view: one vendor payment — header, amount, and the bills it was
 * applied to. No hooks, no navigation. A DRAFT payment here is a
 * recorded-but-not-posted payment: the phone records, the server posts.
 */
export function VendorPaymentDetailsView({
  copy,
  loading,
  error,
  onRetry,
  onBack,
  payment,
  onOpenBill,
}: VendorPaymentDetailsViewProps) {
  return (
    <Screen
      header={
        <AppHeader
          title={payment ? payment.number : copy.title}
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
      ) : !payment ? (
        <EmptyState title={copy.notFound} />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-base font-semibold text-foreground">
                  {payment.supplierName}
                </Text>
                <StatusBadge status={payment.status} label={payment.statusLabel} />
              </View>
              <DetailLine label={copy.dateLabel} value={payment.paymentDate} />
              <DetailLine label={copy.methodLabel} value={payment.methodLabel} />
              <DetailLine label={copy.referenceLabel} value={payment.referenceNumber} />
              <DetailLine label={copy.notesLabel} value={payment.notes} />
              <View className="flex-row items-center justify-between gap-2 pt-1">
                <Text className="text-sm text-muted-foreground">
                  {copy.amountLabel}
                </Text>
                <Text className="text-base font-semibold tabular-nums text-foreground">
                  {payment.amount}
                </Text>
              </View>
              {payment.reversedReason ? (
                <Text className="text-sm text-destructive">
                  {payment.reversedReason}
                </Text>
              ) : null}
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.allocationsTitle} />
            <View className="mt-2">
              {payment.allocations.map((allocation) => (
                <ListRow
                  key={allocation.id}
                  title={allocation.billNumber}
                  value={allocation.amount}
                  onPress={
                    onOpenBill
                      ? () => onOpenBill(allocation.billId)
                      : undefined
                  }
                />
              ))}
            </View>
          </Card>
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
