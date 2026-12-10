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
import type { VendorPaymentStatus } from '../types';

/** One row of the vendor payment list, already translated and formatted by the container. */
export interface VendorPaymentListRow {
  id: string;
  number: string;
  supplierName: string;
  paymentDate: string;
  methodLabel: string;
  amount: string;
  status: VendorPaymentStatus;
  statusLabel: string;
}

export interface VendorPaymentListCopy {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  allLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  errorMessage: string;
  retryLabel: string;
  createLabel: string;
}

export interface VendorPaymentListViewProps {
  copy: VendorPaymentListCopy;
  rows: readonly VendorPaymentListRow[];
  statusOptions: readonly FilterChipOption[];
  selectedStatus: VendorPaymentStatus | null;
  onSelectStatus: (status: VendorPaymentStatus | null) => void;
  search: string;
  onSearchChange: (text: string) => void;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenPayment: (paymentId: string) => void;
  /**
   * Optional: the header Create button (and the empty-state action)
   * render only when this is given. The route omits it when the
   * caller lacks `create:vendor-payment` — a missing handler must
   * hide the button, never leave a dead one.
   */
  onCreate?: () => void;
}

/**
 * Pure view: vendor payments as a searchable, status-filtered FlatList
 * of ListRows. No hooks, no navigation — the container owns data and
 * copy. The vendor-payment namespace has no `ui` copy in contracts, so
 * the copy comes from the vendor-bill namespace's payments keys
 * (`ui.payments.*`, `ui.payDialog.open`) — see the container.
 */
export function VendorPaymentListView({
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
  onOpenPayment,
  onCreate,
}: VendorPaymentListViewProps) {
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
              value === '' ? null : (value as VendorPaymentStatus),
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
                subtitle={`${item.supplierName} · ${item.paymentDate} · ${item.methodLabel}`}
                value={item.amount}
                status={item.status}
                statusLabel={item.statusLabel}
                onPress={() => onOpenPayment(item.id)}
              />
            )}
          />
        </View>
      )}
    </Screen>
  );
}
