/**
 * Pure chart-of-accounts view. Receives already-translated `copy`,
 * already-built tree rows (with server balances) and callbacks from its
 * container. The chart is hierarchical: group accounts render above
 * their children, indented with start-side padding (RTL-safe).
 * A balance of `null` renders as the container's `unknownBalance`
 * ("—") — never as a plausible zero: a missing trial-balance row means
 * the server did not report the account.
 */
import { FlatList, View } from 'react-native';
import {
  EmptyState,
  FilterChips,
  ListRow,
  SearchBar,
  SectionHeader,
  type FilterChipOption,
} from '../../../design-system';
import type { AccountDto, AccountType } from '../types';

export interface ChartRow {
  account: AccountDto;
  depth: number;
  /** Signed minor-unit balance, positive on the account's normal side; null when unknown. */
  balance: string | null;
}

export interface AccountsCopy {
  title: string;
  description: string;
  searchPlaceholder: string;
  newAccountLabel: string;
  allTypesLabel: string;
  typeLabels: Record<AccountType, string>;
  emptyTitle: string;
  emptyDescription: string;
  unknownBalance: string;
}

export interface AccountsViewProps {
  copy: AccountsCopy;
  rows: ChartRow[];
  search: string;
  onSearchChange: (text: string) => void;
  onSearchSubmit: () => void;
  typeOptions: FilterChipOption[];
  selectedType: AccountType | null;
  onSelectType: (type: AccountType | null) => void;
  onOpenAccount: (accountId: string) => void;
  /**
   * Optional: the header "New account" action renders only when this
   * is given (`SectionHeader` hides the action without a handler).
   * The route omits it when the caller lacks `create:accounting`.
   */
  onNewAccount?: () => void;
}

const DEPTH_PADDING: Record<number, string> = {
  0: '',
  1: 'ps-4',
  2: 'ps-8',
  3: 'ps-12',
};

export function AccountsView({
  copy,
  rows,
  search,
  onSearchChange,
  onSearchSubmit,
  typeOptions,
  selectedType,
  onSelectType,
  onOpenAccount,
  onNewAccount,
}: AccountsViewProps) {
  return (
    <View className="flex-1 gap-3">
      <SectionHeader
        title={copy.title}
        subtitle={copy.description}
        actionLabel={copy.newAccountLabel}
        onActionPress={onNewAccount}
      />
      <SearchBar
        value={search}
        onChangeText={onSearchChange}
        placeholder={copy.searchPlaceholder}
        onSubmitEditing={onSearchSubmit}
        testID="accounts-search"
      />
      <FilterChips
        options={typeOptions}
        selectedValue={selectedType ?? ''}
        onSelect={(value) => onSelectType(value ? (value as AccountType) : null)}
        testID="accounts-type-filter"
      />
      {rows.length === 0 ? (
        <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.account.id}
          renderItem={({ item: row }) => (
            <View className={DEPTH_PADDING[Math.min(row.depth, 3)] ?? ''}>
              <ListRow
                title={row.account.name}
                subtitle={`${row.account.code} · ${copy.typeLabels[row.account.type]}`}
                value={row.balance ?? copy.unknownBalance}
                onPress={() => onOpenAccount(row.account.id)}
                showChevron
                testID={`account-row-${row.account.id}`}
              />
            </View>
          )}
        />
      )}
    </View>
  );
}
