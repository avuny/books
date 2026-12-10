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
import type { PurchaseReturnStatus } from '../types';

export interface PurchaseReturnLineRow {
  id: string;
  title: string;
  subtitle: string;
}

export interface PurchaseReturnDetailsCopy {
  title: string;
  notFound: string;
  backLabel: string;
  errorMessage: string;
  retryLabel: string;
  receiptLabel: string;
  dateLabel: string;
  reasonLabel: string;
  notesLabel: string;
  costLabel: string;
  linesTitle: string;
  costNote: string;
}

export interface PurchaseReturnDetailsViewProps {
  copy: PurchaseReturnDetailsCopy;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onBack: () => void;
  returnDoc: {
    number: string;
    purchaseReceiptNumber: string | null;
    supplierName: string;
    returnDate: string;
    reason: string | null;
    notes: string | null;
    totalCost: string;
    status: PurchaseReturnStatus;
    statusLabel: string;
    reversedReason: string | null;
    lines: readonly PurchaseReturnLineRow[];
  } | null;
}

/**
 * Pure view: one purchase return — header, cost, and its lines. Cost
 * comes from the stock engine, never typed by the user. No hooks, no
 * navigation.
 */
export function PurchaseReturnDetailsView({
  copy,
  loading,
  error,
  onRetry,
  onBack,
  returnDoc,
}: PurchaseReturnDetailsViewProps) {
  return (
    <Screen
      header={
        <AppHeader
          title={returnDoc ? returnDoc.number : copy.title}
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
      ) : !returnDoc ? (
        <EmptyState title={copy.notFound} />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-base font-semibold text-foreground">
                  {returnDoc.supplierName}
                </Text>
                <StatusBadge status={returnDoc.status} label={returnDoc.statusLabel} />
              </View>
              <DetailLine label={copy.receiptLabel} value={returnDoc.purchaseReceiptNumber} />
              <DetailLine label={copy.dateLabel} value={returnDoc.returnDate} />
              <DetailLine label={copy.reasonLabel} value={returnDoc.reason} />
              <DetailLine label={copy.notesLabel} value={returnDoc.notes} />
              <View className="flex-row items-center justify-between gap-2 pt-1">
                <Text className="text-sm text-muted-foreground">
                  {copy.costLabel}
                </Text>
                <Text className="text-base font-semibold tabular-nums text-foreground">
                  {returnDoc.totalCost}
                </Text>
              </View>
              <Text className="text-xs text-muted-foreground">{copy.costNote}</Text>
              {returnDoc.reversedReason ? (
                <Text className="text-sm text-destructive">
                  {returnDoc.reversedReason}
                </Text>
              ) : null}
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.linesTitle} />
            <View className="mt-2">
              {returnDoc.lines.map((line) => (
                <ListRow key={line.id} title={line.title} subtitle={line.subtitle} />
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
