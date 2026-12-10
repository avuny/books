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
import type { PurchaseReceiptStatus } from '../types';

export interface PurchaseReceiptLineRow {
  id: string;
  title: string;
  subtitle: string;
  value: string;
}

export interface PurchaseReceiptReturnRow {
  id: string;
  number: string;
  returnDate: string;
  cost: string;
  status: string;
  statusLabel: string;
}

export interface PurchaseReceiptDetailsCopy {
  title: string;
  notFound: string;
  backLabel: string;
  errorMessage: string;
  retryLabel: string;
  orderLabel: string;
  dateLabel: string;
  referenceLabel: string;
  notesLabel: string;
  billStatusLabel: string;
  totalValueLabel: string;
  linesTitle: string;
  createBillLabel: string;
  returnsTitle: string;
  returnsEmpty: string;
  newReturnLabel: string;
  reversedLabel: string;
}

export interface PurchaseReceiptDetailsViewProps {
  copy: PurchaseReceiptDetailsCopy;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onBack: () => void;
  receipt: {
    number: string;
    purchaseOrderNumber: string | null;
    supplierName: string;
    receiptDate: string;
    supplierDeliveryReference: string | null;
    notes: string | null;
    status: PurchaseReceiptStatus;
    statusLabel: string;
    billStatus: string;
    billStatusLabel: string;
    totalValue: string;
    reversedReason: string | null;
    lines: readonly PurchaseReceiptLineRow[];
  } | null;
  onCreateBill?: () => void;
  returnsLoading: boolean;
  returns: readonly PurchaseReceiptReturnRow[];
  onOpenReturn?: (returnId: string) => void;
  onCreateReturn?: () => void;
}

/**
 * Pure view: one purchase receipt — header, value, and its lines.
 * No hooks, no navigation. "Create bill" opens the bill form for this
 * receipt (only for POSTED receipts that are not fully billed).
 */
export function PurchaseReceiptDetailsView({
  copy,
  loading,
  error,
  onRetry,
  onBack,
  receipt,
  onCreateBill,
  returnsLoading,
  returns,
  onOpenReturn,
  onCreateReturn,
}: PurchaseReceiptDetailsViewProps) {
  return (
    <Screen
      header={
        <AppHeader
          title={receipt ? receipt.number : copy.title}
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
      ) : !receipt ? (
        <EmptyState title={copy.notFound} />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-base font-semibold text-foreground">
                  {receipt.supplierName}
                </Text>
                <StatusBadge status={receipt.status} label={receipt.statusLabel} />
              </View>
              <DetailLine label={copy.orderLabel} value={receipt.purchaseOrderNumber} />
              <DetailLine label={copy.dateLabel} value={receipt.receiptDate} />
              <DetailLine label={copy.referenceLabel} value={receipt.supplierDeliveryReference} />
              <DetailLine label={copy.notesLabel} value={receipt.notes} />
              <View className="flex-row items-center justify-between gap-2 pt-1">
                <Text className="text-sm text-muted-foreground">
                  {copy.billStatusLabel}
                </Text>
                <StatusBadge status={receipt.billStatus} label={receipt.billStatusLabel} />
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-sm text-muted-foreground">
                  {copy.totalValueLabel}
                </Text>
                <Text className="text-base font-semibold tabular-nums text-foreground">
                  {receipt.totalValue}
                </Text>
              </View>
              {receipt.reversedReason ? (
                <Text className="text-sm text-destructive">
                  {receipt.reversedReason}
                </Text>
              ) : null}
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.linesTitle} />
            <View className="mt-2">
              {receipt.lines.map((line) => (
                <ListRow
                  key={line.id}
                  title={line.title}
                  subtitle={line.subtitle}
                  value={line.value}
                />
              ))}
            </View>
          </Card>

          {onCreateBill && receipt.status === 'POSTED' && receipt.billStatus !== 'BILLED' ? (
            <Button
              label={copy.createBillLabel}
              variant="secondary"
              onPress={onCreateBill}
            />
          ) : null}

          <Card>
            <SectionHeader
              title={copy.returnsTitle}
              actionLabel={onCreateReturn ? copy.newReturnLabel : undefined}
              onActionPress={onCreateReturn}
            />
            <View className="mt-2">
              {returnsLoading ? (
                <SkeletonCard />
              ) : returns.length === 0 ? (
                <Text className="py-2 text-sm text-muted-foreground">
                  {copy.returnsEmpty}
                </Text>
              ) : (
                returns.map((returnRow) => (
                  <ListRow
                    key={returnRow.id}
                    title={returnRow.number}
                    subtitle={returnRow.returnDate}
                    value={returnRow.cost}
                    status={returnRow.status}
                    statusLabel={returnRow.statusLabel}
                    onPress={
                      onOpenReturn ? () => onOpenReturn(returnRow.id) : undefined
                    }
                  />
                ))
              )}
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
