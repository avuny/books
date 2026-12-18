/**
 * Pure journal entries view. Receives already-translated `copy`,
 * already-formatted amounts and callbacks from its container.
 * Amounts are the server's `totalDebit` (minor units) in the entry's
 * currency — the phone never sums lines itself.
 */
import { FlatList, Text, View } from 'react-native';
import {
  Button,
  EmptyState,
  FilterChips,
  type FilterChipOption,
  ListRow,
  SearchBar,
  SectionHeader,
} from '../../../design-system';
import type {
  JournalEntryListItemDto,
  JournalEntryStatus,
} from '../types';

export interface JournalListRow {
  entry: JournalEntryListItemDto;
  /** Formatted `totalDebit` in the entry currency. */
  amount: string;
}

export interface JournalListCopy {
  title: string;
  description: string;
  searchPlaceholder: string;
  newEntryLabel: string;
  allStatusesLabel: string;
  statusLabels: Record<JournalEntryStatus, string>;
  emptyTitle: string;
  emptyDescription: string;
  previousLabel: string;
  nextLabel: string;
  pageLabel: string;
}

export interface JournalListViewProps {
  copy: JournalListCopy;
  rows: JournalListRow[];
  search: string;
  onSearchChange: (text: string) => void;
  onSearchSubmit: () => void;
  statusOptions: FilterChipOption[];
  selectedStatus: JournalEntryStatus | null;
  onSelectStatus: (status: JournalEntryStatus | null) => void;
  page: number;
  pageCount: number;
  onPreviousPage: () => void;
  onNextPage: () => void;
  onOpenEntry: (entryId: string) => void;
  /**
   * Optional: the header "New journal entry" action renders only
   * when this is given (`SectionHeader` hides the action without a
   * handler). The route omits it when the caller lacks
   * `create:accounting` — the server journal-create route checks
   * that key (there is no grantable journal-only key in the
   * registry; `create_journal` is event-only).
   */
  onNewEntry?: () => void;
}

export function JournalListView({
  copy,
  rows,
  search,
  onSearchChange,
  onSearchSubmit,
  statusOptions,
  selectedStatus,
  onSelectStatus,
  page,
  pageCount,
  onPreviousPage,
  onNextPage,
  onOpenEntry,
  onNewEntry,
}: JournalListViewProps) {
  return (
    <View className="flex-1 gap-3">
      <SectionHeader
        title={copy.title}
        subtitle={copy.description}
        actionLabel={copy.newEntryLabel}
        onActionPress={onNewEntry}
      />
      <SearchBar
        value={search}
        onChangeText={onSearchChange}
        placeholder={copy.searchPlaceholder}
        onSubmitEditing={onSearchSubmit}
        testID="journal-search"
      />
      <FilterChips
        options={statusOptions}
        selectedValue={selectedStatus ?? ''}
        onSelect={(value) => onSelectStatus(value ? (value as JournalEntryStatus) : null)}
        testID="journal-status-filter"
      />
      {rows.length === 0 ? (
        <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.entry.id}
          renderItem={({ item: row }) => (
            <ListRow
              title={row.entry.entryNumber}
              subtitle={
                row.entry.description
                  ? `${row.entry.date} · ${row.entry.description}`
                  : row.entry.date
              }
              value={row.amount}
              status={row.entry.status}
              statusLabel={copy.statusLabels[row.entry.status]}
              onPress={() => onOpenEntry(row.entry.id)}
              showChevron
              testID={`journal-row-${row.entry.id}`}
            />
          )}
        />
      )}
      {pageCount > 1 ? (
        <View className="flex-row items-center justify-between gap-3">
          <Button
            label={copy.previousLabel}
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onPress={onPreviousPage}
          />
          <Text className="text-sm text-muted-foreground">{copy.pageLabel}</Text>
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
  );
}
