import { FlatList, View } from 'react-native';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SearchBar,
  SkeletonCard,
} from '../../../design-system';

export interface VendorListRow {
  id: string;
  name: string;
  subtitle?: string;
}

export interface VendorListCopy {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  emptyTitle: string;
  emptyDescription: string;
  errorMessage: string;
  retryLabel: string;
}

export interface VendorListViewProps {
  copy: VendorListCopy;
  rows: readonly VendorListRow[];
  search: string;
  onSearchChange: (text: string) => void;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpenVendor: (partyId: string) => void;
}

/**
 * Pure view: vendors as a searchable FlatList. Vendors are parties with
 * the VENDOR role; this screen lives in the vendor-bill area because the
 * Sales agent owns party-module and it does not exist yet (see TODO.md).
 */
export function VendorListView({
  copy,
  rows,
  search,
  onSearchChange,
  loading,
  error,
  onRetry,
  onOpenVendor,
}: VendorListViewProps) {
  return (
    <Screen
      scrollable={false}
      header={<AppHeader title={copy.title} subtitle={copy.subtitle} />}
    >
      <View className="pb-4">
        <SearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder={copy.searchPlaceholder}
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
                title={item.name}
                subtitle={item.subtitle}
                onPress={() => onOpenVendor(item.id)}
              />
            )}
          />
        </View>
      )}
    </Screen>
  );
}
