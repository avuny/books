import { FlatList, RefreshControl, Text, View } from 'react-native';
import {
  Button,
  EmptyState,
  ErrorState,
  FilterChips,
  LoadingSkeleton,
  Screen,
  type FilterChipOption,
} from '../../../design-system';
import type { StockMovementLineHistoryItem } from '@avuny/contracts/stock-movement';
import { StockMovementRowCard, type StockMovementRowCardCopy } from './stock-movement-row-card';

/** Pure view: movement history. Receives already-translated copy from its container. */
export type StockMovementListViewCopy = {
  title: string;
  emptyTitle: string;
  emptyDescription: string;
  errorMessage: string;
  retryLabel: string;
  loadMoreLabel: string;
  /** "{from}–{to} of {total}" summary, already interpolated. */
  summary: string;
  getTypeLabel: (type: string) => string;
  getDirectionLabel: (direction: 'IN' | 'OUT') => string;
  reversalLabel: string;
  formatPostedAt: (iso: string) => string;
};

export type StockMovementListViewProps = {
  copy: StockMovementListViewCopy;
  movements: StockMovementLineHistoryItem[];
  total: number;
  page: number;
  pageCount: number;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  typeFilter: string | null;
  typeOptions: FilterChipOption[];
  onTypeFilterChange: (type: string | null) => void;
  onRefresh: () => void;
  onLoadMore: () => void;
  onViewMovement?: (movement: StockMovementLineHistoryItem) => void;
};

export function StockMovementListView({
  copy,
  movements,
  total,
  page,
  pageCount,
  isLoading,
  isFetching,
  isError,
  typeFilter,
  typeOptions,
  onTypeFilterChange,
  onRefresh,
  onLoadMore,
  onViewMovement,
}: StockMovementListViewProps) {
  const baseRowCopy: Omit<StockMovementRowCardCopy, 'postedAt'> = {
    getTypeLabel: copy.getTypeLabel,
    getDirectionLabel: copy.getDirectionLabel,
    reversalLabel: copy.reversalLabel,
  };

  return (
    <Screen
      testID="stock-movement-list"
      refreshControl={
        <RefreshControl refreshing={isFetching && !isLoading} onRefresh={onRefresh} />
      }
    >
      <View className="gap-3 px-4 pb-4">
        <FilterChips
          options={typeOptions}
          selectedValue={typeFilter}
          onSelect={onTypeFilterChange}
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
        ) : movements.length === 0 ? (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        ) : (
          <>
            <FlatList
              data={movements}
              keyExtractor={(item) => item.lineId}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <StockMovementRowCard
                  movement={item}
                  copy={{
                    ...baseRowCopy,
                    postedAt: copy.formatPostedAt(item.postedAt),
                  }}
                  onPress={
                    onViewMovement ? () => onViewMovement(item) : undefined
                  }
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
