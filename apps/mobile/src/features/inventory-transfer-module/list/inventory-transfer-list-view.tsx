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
import type { InventoryTransferListItemDto } from '../types';
import { InventoryTransferMobileCard } from './inventory-transfer-mobile-card';

/** Pure view: transfer list. Receives already-translated copy from its container. */
export type InventoryTransferListViewCopy = {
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
  createLabel: string;
  getStatusLabel: (status: string) => string;
};

export type InventoryTransferListViewProps = {
  copy: InventoryTransferListViewCopy;
  transfers: InventoryTransferListItemDto[];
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
  onRefresh: () => void;
  onLoadMore: () => void;
  onCreatePress?: () => void;
  onViewTransfer: (transferId: string) => void;
};

export function InventoryTransferListView({
  copy,
  transfers,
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
  onRefresh,
  onLoadMore,
  onCreatePress,
  onViewTransfer,
}: InventoryTransferListViewProps) {
  return (
    <Screen
      testID="inventory-transfer-list"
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
        {onCreatePress ? (
          <Button label={copy.createLabel} onPress={onCreatePress} />
        ) : null}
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
        ) : transfers.length === 0 ? (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        ) : (
          <>
            <FlatList
              data={transfers}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <InventoryTransferMobileCard
                  transfer={item}
                  statusLabel={copy.getStatusLabel(item.status)}
                  onPress={() => onViewTransfer(item.id)}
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
