import { FlatList, RefreshControl, Text, View } from 'react-native';
import {
  Button,
  EmptyState,
  ErrorState,
  FilterChips,
  LoadingSkeleton,
  Screen,
  SearchBar,
  type FilterChipOption,
} from '../../../design-system';
import type { WarehouseListItemDto } from '../types';
import { WarehouseMobileCard } from './warehouse-mobile-card';

/** Pure view: warehouse list. Receives already-translated copy from its container. */
export type WarehouseListViewCopy = {
  title: string;
  description: string;
  searchPlaceholder: string;
  emptyTitle: string;
  emptyDescription: string;
  errorMessage: string;
  retryLabel: string;
  loadMoreLabel: string;
  /** "{from}–{to} of {total}" summary, already interpolated. */
  summary: string;
  getTypeLabel: (type: 'physical' | 'virtual') => string;
  getStatusLabel: (warehouse: WarehouseListItemDto) => string;
};

export type WarehouseListViewProps = {
  copy: WarehouseListViewCopy;
  warehouses: WarehouseListItemDto[];
  total: number;
  page: number;
  pageCount: number;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  search: string;
  onSearchChange: (text: string) => void;
  status: string;
  statusOptions: FilterChipOption[];
  onStatusChange: (status: string) => void;
  type: string;
  typeOptions: FilterChipOption[];
  onTypeChange: (type: string) => void;
  onRefresh: () => void;
  onLoadMore: () => void;
  onViewWarehouse: (warehouseId: string) => void;
};

export function WarehouseListView({
  copy,
  warehouses,
  page,
  pageCount,
  isLoading,
  isFetching,
  isError,
  search,
  onSearchChange,
  status,
  statusOptions,
  onStatusChange,
  type,
  typeOptions,
  onTypeChange,
  onRefresh,
  onLoadMore,
  onViewWarehouse,
}: WarehouseListViewProps) {
  return (
    <Screen
      testID="warehouse-list"
      refreshControl={
        <RefreshControl refreshing={isFetching && !isLoading} onRefresh={onRefresh} />
      }
    >
      <View className="gap-3 px-4 pb-4">
        <View className="gap-1 pt-2">
          <Text className="text-xl font-semibold text-foreground">{copy.title}</Text>
          <Text className="text-sm text-muted-foreground">{copy.description}</Text>
        </View>
        <SearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder={copy.searchPlaceholder}
        />
        <FilterChips
          options={statusOptions}
          selectedValue={status}
          onSelect={(value) => value && onStatusChange(value)}
        />
        <FilterChips
          options={typeOptions}
          selectedValue={type}
          onSelect={(value) => value && onTypeChange(value)}
        />
        {isLoading ? (
          <View className="gap-2">
            <LoadingSkeleton className="h-16 w-full" />
            <LoadingSkeleton className="h-16 w-full" />
            <LoadingSkeleton className="h-16 w-full" />
          </View>
        ) : isError ? (
          <ErrorState
            message={copy.errorMessage}
            retryLabel={copy.retryLabel}
            onRetry={onRefresh}
          />
        ) : warehouses.length === 0 ? (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        ) : (
          <>
            <FlatList
              data={warehouses}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <WarehouseMobileCard
                  warehouse={item}
                  typeLabel={copy.getTypeLabel(item.type)}
                  statusLabel={copy.getStatusLabel(item)}
                  onPress={() => onViewWarehouse(item.id)}
                />
              )}
            />
            <Text className="text-center text-xs text-muted-foreground">
              {copy.summary}
            </Text>
            {page < pageCount ? (
              <Button
                label={copy.loadMoreLabel}
                variant="secondary"
                onPress={onLoadMore}
                loading={isFetching}
              />
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
