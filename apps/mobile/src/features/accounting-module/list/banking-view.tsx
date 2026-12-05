/**
 * Pure banking / cash accounts view. There is no separate bank-account
 * entity: cash and bank are the chart subtrees under the `CASH` and
 * `BANK` system accounts (see `lib/account-tree.ts`). Rows receive
 * already-formatted balances from the container; a `null` balance
 * renders as `unknownBalance` ("—"), never as a plausible zero.
 */
import { FlatList, View } from 'react-native';
import {
  EmptyState,
  ListRow,
  MetricCard,
  SectionHeader,
} from '../../../design-system';
import type { AccountDto } from '../types';

export interface BankingRow {
  account: AccountDto;
  /** Formatted signed balance; null when the server did not report it. */
  balance: string | null;
}

export interface BankingCopy {
  title: string;
  description: string;
  cashTitle: string;
  bankTitle: string;
  totalCashLabel: string;
  totalBankLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  unknownBalance: string;
}

export interface BankingViewProps {
  copy: BankingCopy;
  cashRows: BankingRow[];
  bankRows: BankingRow[];
  /** Formatted totals; null when any account balance is unknown. */
  totalCash: string | null;
  totalBank: string | null;
  onOpenAccount: (accountId: string) => void;
}

function BankingSection({
  title,
  rows,
  unknownBalance,
  onOpenAccount,
  testID,
}: {
  title: string;
  rows: BankingRow[];
  unknownBalance: string;
  onOpenAccount: (accountId: string) => void;
  testID: string;
}) {
  return (
    <View className="gap-2">
      <SectionHeader title={title} />
      {rows.length === 0 ? (
        <EmptyState title={title} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.account.id}
          renderItem={({ item: row }) => (
            <ListRow
              title={row.account.name}
              subtitle={row.account.code}
              value={row.balance ?? unknownBalance}
              onPress={() => onOpenAccount(row.account.id)}
              showChevron
              testID={`${testID}-${row.account.id}`}
            />
          )}
        />
      )}
    </View>
  );
}

export function BankingView({
  copy,
  cashRows,
  bankRows,
  totalCash,
  totalBank,
  onOpenAccount,
}: BankingViewProps) {
  if (cashRows.length === 0 && bankRows.length === 0) {
    return (
      <View className="flex-1 gap-3">
        <SectionHeader title={copy.title} subtitle={copy.description} />
        <EmptyState
          title={copy.emptyTitle}
          description={copy.emptyDescription}
        />
      </View>
    );
  }
  return (
    <View className="flex-1 gap-4">
      <SectionHeader title={copy.title} subtitle={copy.description} />
      <View className="flex-row gap-3">
        <View className="flex-1">
          <MetricCard
            label={copy.totalCashLabel}
            value={totalCash ?? copy.unknownBalance}
          />
        </View>
        <View className="flex-1">
          <MetricCard
            label={copy.totalBankLabel}
            value={totalBank ?? copy.unknownBalance}
          />
        </View>
      </View>
      <BankingSection
        title={copy.cashTitle}
        rows={cashRows}
        unknownBalance={copy.unknownBalance}
        onOpenAccount={onOpenAccount}
        testID="cash-row"
      />
      <BankingSection
        title={copy.bankTitle}
        rows={bankRows}
        unknownBalance={copy.unknownBalance}
        onOpenAccount={onOpenAccount}
        testID="bank-row"
      />
    </View>
  );
}
