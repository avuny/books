import { FlatList, Text, View } from 'react-native';
import {
  AppHeader,
  Button,
  EmptyState,
  ErrorState,
  FilterChips,
  ListRow,
  Screen,
  SearchBar,
  SkeletonCard,
  type FilterChipOption,
} from '../../../design-system';
import type { PurchaseOrderStatus } from '../types';

/** One row of the purchase order list, already translated and formatted by the container. */
export interface PurchaseOrderListRow {
  id: string;
  number: string;
  supplierName: string;
  orderDate: string;
  total: string;
  status: PurchaseOrderStatus;
  statusLabel: string;
}

export interface PurchaseOrderListCopy {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  allLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  errorMessage: string;
  retryLabel: string;
  createLabel: string;
  pageLabel: string;
  previousLabel: string;
  nextLabel: string;
}

export interface PurchaseOrderListViewProps {
  copy: PurchaseOrderListCopy;
  rows: readonly PurchaseOrderListRow[];
  statusOptions: readonly FilterChipOption[];
  selectedStatus: PurchaseOrderStatus | null;
  onSelectStatus: (status: PurchaseOrderStatus | null) => void;
  search: string;
  onSearchChange: (text: string) => void;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenOrder: (orderId: string) => void;
  /**
   * Optional: the header Create button renders only when this is
   * given. The route omits it when the caller lacks
   * `create:purchase-order` — a missing handler must hide the
   * button, never leave a dead one.
   */
  onCreate?: () => void;
  page: number;
  pageCount: number;
  onPreviousPage: () => void;
  onNextPage: () => void;
}

/**
 * Pure view: purchase orders as a searchable, status-filtered FlatList
 * of ListRows, with server-side pagination. No hooks, no navigation —
 * the container owns data and copy.
 */
export function PurchaseOrderListView({
  copy,
  rows,
  statusOptions,
  selectedStatus,
  onSelectStatus,
  search,
  onSearchChange,
  loading,
  error,
  onRetry,
  onOpenOrder,
  onCreate,
  page,
  pageCount,
  onPreviousPage,
  onNextPage,
}: PurchaseOrderListViewProps) {
  return (
    <Screen
      scrollable={false}
      header={
        <AppHeader
          title={copy.title}
          subtitle={copy.subtitle}
          actions={
            onCreate ? (
              <Button label={copy.createLabel} size="sm" onPress={onCreate} />
            ) : undefined
          }
        />
      }
    >
      <View className="gap-3 pb-4">
        <SearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder={copy.searchPlaceholder}
        />
        <FilterChips
          options={statusOptions}
          selectedValue={selectedStatus ?? ''}
          onSelect={(value) =>
            onSelectStatus(
              value === '' ? null : (value as PurchaseOrderStatus),
            )
          }
        />
      </View>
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
        <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
      ) : (
        <View className="flex-1">
          <FlatList
            data={rows}
            keyExtractor={(row) => row.id}
            renderItem={({ item }) => (
              <ListRow
                title={item.number}
                subtitle={`${item.supplierName} · ${item.orderDate}`}
                value={item.total}
                status={item.status}
                statusLabel={item.statusLabel}
                onPress={() => onOpenOrder(item.id)}
              />
            )}
          />
          {pageCount > 1 ? (
            <View className="flex-row items-center justify-between pt-3">
              <Button
                label={copy.previousLabel}
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onPress={onPreviousPage}
              />
              <Text className="text-sm text-muted-foreground">
                {copy.pageLabel.replace('{page}', String(page)).replace('{pages}', String(pageCount))}
              </Text>
              <Button
                label={copy.nextLabel}
                variant="secondary"
                size="sm"
                disabled={page >= pageCount}
                onPress={onNextPage}
              />
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
