import type { ReactNode } from 'react';
import { FlatList, View } from 'react-native';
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
import type { VendorBillStatus } from '../types';

/** One row of the vendor bill list, already translated and formatted by the container. */
export interface VendorBillListRow {
  id: string;
  number: string;
  supplierName: string;
  invoiceDate: string;
  total: string;
  outstanding: string;
  status: VendorBillStatus;
  statusLabel: string;
}

export interface VendorBillListCopy {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  allLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  errorMessage: string;
  retryLabel: string;
  createLabel: string;
  loadingLabel: string;
}

export interface VendorBillListViewProps {
  /** Header trailing slot (the route passes the More action). */
  headerAction?: ReactNode;
  copy: VendorBillListCopy;
  rows: readonly VendorBillListRow[];
  statusOptions: readonly FilterChipOption[];
  selectedStatus: VendorBillStatus | null;
  onSelectStatus: (status: VendorBillStatus | null) => void;
  search: string;
  onSearchChange: (text: string) => void;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenBill: (billId: string) => void;
  /**
   * Optional: the header Create button renders only when this is
   * given. The route omits it when the caller lacks
   * `create:vendor-bill` — a missing handler must hide the button,
   * never leave a dead one.
   */
  onCreate?: () => void;
}

/**
 * Pure view: vendor bills as a searchable, status-filtered FlatList of
 * ListRows. No hooks, no navigation — the container owns data and copy.
 */
export function VendorBillListView({
  headerAction,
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
  onOpenBill,
  onCreate,
}: VendorBillListViewProps) {
  return (
    <Screen
      scrollable={false}
      header={
        <AppHeader
          title={copy.title}
          subtitle={copy.subtitle}
          actions={
            <View className="flex-row items-center gap-2">
              {onCreate ? (
                <Button
                  label={copy.createLabel}
                  size="sm"
                  onPress={onCreate}
                />
              ) : null}
              {headerAction}
            </View>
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
            onSelectStatus(value === '' ? null : (value as VendorBillStatus))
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
        <EmptyState
          title={copy.emptyTitle}
          description={copy.emptyDescription}
          actionLabel={copy.createLabel}
          onActionPress={onCreate}
        />
      ) : (
        <View className="flex-1">
          <FlatList
            data={rows}
            keyExtractor={(row) => row.id}
            renderItem={({ item }) => (
              <ListRow
                title={item.number}
                subtitle={`${item.supplierName} · ${item.invoiceDate}`}
                value={item.total}
                status={item.status}
                statusLabel={item.statusLabel}
                onPress={() => onOpenBill(item.id)}
              />
            )}
          />
        </View>
      )}
    </Screen>
  );
}
