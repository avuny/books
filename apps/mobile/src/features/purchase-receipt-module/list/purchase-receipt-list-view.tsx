import { FlatList, View } from 'react-native';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SkeletonCard,
} from '../../../design-system';
import type { PurchaseReceiptStatus } from '../types';

/** One row of the receipts-of-an-order list, already translated and formatted by the container. */
export interface PurchaseReceiptListRow {
  id: string;
  number: string;
  receiptDate: string;
  value: string;
  status: PurchaseReceiptStatus;
  statusLabel: string;
  billStatusLabel: string;
}

export interface PurchaseReceiptListCopy {
  title: string;
  subtitle: string;
  emptyTitle: string;
  errorMessage: string;
  retryLabel: string;
}

export interface PurchaseReceiptListViewProps {
  copy: PurchaseReceiptListCopy;
  rows: readonly PurchaseReceiptListRow[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenReceipt: (receiptId: string) => void;
  onBack?: () => void;
  backLabel?: string;
}

/**
 * Pure view: the receipts of one purchase order. There is no global
 * receipt list endpoint — this list is always scoped to an order.
 */
export function PurchaseReceiptListView({
  copy,
  rows,
  loading,
  error,
  onRetry,
  onOpenReceipt,
  onBack,
  backLabel,
}: PurchaseReceiptListViewProps) {
  return (
    <Screen
      scrollable={false}
      header={
        <AppHeader
          title={copy.title}
          subtitle={copy.subtitle}
          onBack={onBack}
          backLabel={backLabel}
        />
      }
    >
      {loading ? (
        <View className="gap-2">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : error ? (
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : rows.length === 0 ? (
        <EmptyState title={copy.emptyTitle} />
      ) : (
        <View className="flex-1">
          <FlatList
            data={rows}
            keyExtractor={(row) => row.id}
            renderItem={({ item }) => (
              <ListRow
                title={item.number}
                subtitle={`${item.receiptDate} · ${item.billStatusLabel}`}
                value={item.value}
                status={item.status}
                statusLabel={item.statusLabel}
                onPress={() => onOpenReceipt(item.id)}
              />
            )}
          />
        </View>
      )}
    </Screen>
  );
}
