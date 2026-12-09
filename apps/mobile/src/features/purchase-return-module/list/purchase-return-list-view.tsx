import { FlatList, View } from 'react-native';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SkeletonCard,
} from '../../../design-system';
import type { PurchaseReturnStatus } from '../types';

/** One row of the returns-of-a-receipt list, already translated and formatted by the container. */
export interface PurchaseReturnListRow {
  id: string;
  number: string;
  returnDate: string;
  cost: string;
  status: PurchaseReturnStatus;
  statusLabel: string;
}

export interface PurchaseReturnListCopy {
  title: string;
  subtitle: string;
  emptyTitle: string;
  errorMessage: string;
  retryLabel: string;
  backLabel: string;
}

export interface PurchaseReturnListViewProps {
  copy: PurchaseReturnListCopy;
  rows: readonly PurchaseReturnListRow[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenReturn: (returnId: string) => void;
  onBack?: () => void;
}

/**
 * Pure view: the returns of one purchase receipt. There is no global
 * return list endpoint — this list is always scoped to a receipt.
 */
export function PurchaseReturnListView({
  copy,
  rows,
  loading,
  error,
  onRetry,
  onOpenReturn,
  onBack,
}: PurchaseReturnListViewProps) {
  return (
    <Screen
      scrollable={false}
      header={
        <AppHeader
          title={copy.title}
          subtitle={copy.subtitle}
          onBack={onBack}
          backLabel={copy.backLabel}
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
                subtitle={item.returnDate}
                value={item.cost}
                status={item.status}
                statusLabel={item.statusLabel}
                onPress={() => onOpenReturn(item.id)}
              />
            )}
          />
        </View>
      )}
    </Screen>
  );
}
