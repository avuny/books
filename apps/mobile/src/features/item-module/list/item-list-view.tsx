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
import type { ItemListItemDto } from '../types';
import { ItemMobileCard } from './item-mobile-card';

/** Pure view: item list. Receives already-translated copy from its container. */
export type ItemListViewCopy = {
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
  getStatusLabel: (isActive: boolean) => string;
  getTrackedLabel: (item: ItemListItemDto) => string | null;
  statusTabsAria: string;
};

export type ItemListViewProps = {
  copy: ItemListViewCopy;
  items: ItemListItemDto[];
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
  categoryId: string | null;
  categoryOptions: FilterChipOption[];
  onCategoryChange: (categoryId: string | null) => void;
  onRefresh: () => void;
  onLoadMore: () => void;
  onCreatePress?: () => void;
  onViewItem: (itemId: string) => void;
};

export function ItemListView({
  copy,
  items,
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
  categoryId,
  categoryOptions,
  onCategoryChange,
  onRefresh,
  onLoadMore,
  onCreatePress,
  onViewItem,
}: ItemListViewProps) {
  // TEMPORARY launch probe (capture run 48551320760): says whether this view
  // is reached at all and with what data. Remove once the capture run is green.
  console.log(
    '[preview-probe] item-list-view render: items=',
    items.length,
    'loading=',
    isLoading,
    'error=',
    isError,
    'title=',
    copy.title,
  );
  return (
    <Screen
      testID="item-list"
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
        {categoryOptions.length > 1 ? (
          <FilterChips
            options={categoryOptions}
            selectedValue={categoryId ?? 'all'}
            onSelect={onCategoryChange}
          />
        ) : null}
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
        ) : items.length === 0 ? (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        ) : (
          <>
            <FlatList
              data={items}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <ItemMobileCard
                  item={item}
                  statusLabel={copy.getStatusLabel(item.isActive)}
                  trackedLabel={copy.getTrackedLabel(item)}
                  onPress={() => onViewItem(item.id)}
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
