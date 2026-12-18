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
import type { InventoryAdjustmentListItemDto } from '../types';
import { InventoryAdjustmentMobileCard } from './inventory-adjustment-mobile-card';

/** Pure view: adjustment list. Receives already-translated copy from its container. */
export type InventoryAdjustmentListViewCopy = {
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

export type InventoryAdjustmentListViewProps = {
  copy: InventoryAdjustmentListViewCopy;
  adjustments: InventoryAdjustmentListItemDto[];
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
  onViewAdjustment: (adjustmentId: string) => void;
};

export function InventoryAdjustmentListView({
  copy,
  adjustments,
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
  onViewAdjustment,
}: InventoryAdjustmentListViewProps) {
  return (
    <Screen
      testID="inventory-adjustment-list"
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
        ) : adjustments.length === 0 ? (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        ) : (
          <>
            <FlatList
              data={adjustments}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <InventoryAdjustmentMobileCard
                  adjustment={item}
                  statusLabel={copy.getStatusLabel(item.status)}
                  onPress={() => onViewAdjustment(item.id)}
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
