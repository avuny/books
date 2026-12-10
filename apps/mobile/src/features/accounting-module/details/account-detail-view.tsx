/**
 * Pure account detail view. Receives already-translated `copy` and
 * already-formatted values from its container. Shows the account, its
 * balance (from the trial balance — never computed here), its children,
 * and, for postable accounts, its general ledger lines with running
 * balances (server-computed).
 */
import { FlatList, Text, View } from 'react-native';
import {
  Button,
  Card,
  EmptyState,
  ListRow,
  SectionHeader,
  StatusBadge,
  getStatusTone,
} from '../../../design-system';
import type { AccountDto } from '../types';

export interface AccountLedgerRow {
  id: string;
  title: string;
  subtitle: string;
  balance: string;
}

export interface AccountChildRow {
  account: AccountDto;
  balance: string | null;
  typeLabel: string;
}

export interface AccountDetailCopy {
  backLabel: string;
  systemLabel: string;
  balanceLabel: string;
  typeLabel: string;
  normalBalanceLabel: string;
  parentLabel: string;
  allowPostingLabel: string;
  yesLabel: string;
  noLabel: string;
  createdLabel: string;
  updatedLabel: string;
  childrenTitle: string;
  ledgerTitle: string;
  openingBalanceLabel: string;
  closingBalanceLabel: string;
  totalDebitLabel: string;
  totalCreditLabel: string;
  emptyLedgerTitle: string;
  unknownBalance: string;
  previousLabel: string;
  nextLabel: string;
  pageLabel: string;
}

export interface AccountDetailViewProps {
  copy: AccountDetailCopy;
  account: AccountDto;
  typeLabel: string;
  normalBalanceLabel: string;
  parentName: string | null;
  balance: string | null;
  children: AccountChildRow[];
  ledger: {
    openingBalance: string;
    closingBalance: string;
    totalDebit: string;
    totalCredit: string;
    rows: AccountLedgerRow[];
    page: number;
    pageCount: number;
  } | null;
  onBack: () => void;
  onOpenAccount: (accountId: string) => void;
  onLedgerPreviousPage: () => void;
  onLedgerNextPage: () => void;
}

export function AccountDetailView({
  copy,
  account,
  typeLabel,
  normalBalanceLabel,
  parentName,
  balance,
  children,
  ledger,
  onBack,
  onOpenAccount,
  onLedgerPreviousPage,
  onLedgerNextPage,
}: AccountDetailViewProps) {
  return (
    <View className="flex-1 gap-4">
      <Button label={copy.backLabel} variant="ghost" size="sm" onPress={onBack} />
      <Card>
        <View className="gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="text-lg font-semibold text-foreground">
              {account.name}
            </Text>
            {account.isSystem ? (
              <StatusBadge
                status="system"
                label={copy.systemLabel}
                tone={getStatusTone('new')}
              />
            ) : null}
          </View>
          <Text className="text-sm text-muted-foreground">{account.code}</Text>
          {account.description ? (
            <Text className="text-sm text-foreground">{account.description}</Text>
          ) : null}
          <Text className="text-base font-semibold text-foreground">
            {copy.balanceLabel}: {balance ?? copy.unknownBalance}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {copy.typeLabel}: {typeLabel}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {copy.normalBalanceLabel}: {normalBalanceLabel}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {copy.parentLabel}: {parentName ?? copy.unknownBalance}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {copy.allowPostingLabel}:{' '}
            {account.allowPosting ? copy.yesLabel : copy.noLabel}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {copy.createdLabel}: {account.createdAt.slice(0, 10)}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {copy.updatedLabel}: {account.updatedAt.slice(0, 10)}
          </Text>
        </View>
      </Card>

      {children.length > 0 ? (
        <View className="gap-2">
          <SectionHeader title={copy.childrenTitle} />
          <FlatList
            data={children}
            keyExtractor={(row) => row.account.id}
            renderItem={({ item: row }) => (
              <ListRow
                title={row.account.name}
                subtitle={`${row.account.code} · ${row.typeLabel}`}
                value={row.balance ?? copy.unknownBalance}
                onPress={() => onOpenAccount(row.account.id)}
                showChevron
                testID={`account-child-${row.account.id}`}
              />
            )}
          />
        </View>
      ) : null}

      {ledger ? (
        <View className="gap-2">
          <SectionHeader title={copy.ledgerTitle} />
          <Card>
            <View className="gap-1">
              <Text className="text-sm text-muted-foreground">
                {copy.openingBalanceLabel}: {ledger.openingBalance}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {copy.closingBalanceLabel}: {ledger.closingBalance}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {copy.totalDebitLabel}: {ledger.totalDebit}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {copy.totalCreditLabel}: {ledger.totalCredit}
              </Text>
            </View>
          </Card>
          {ledger.rows.length === 0 ? (
            <EmptyState title={copy.emptyLedgerTitle} />
          ) : (
            <FlatList
              data={ledger.rows}
              keyExtractor={(row) => row.id}
              renderItem={({ item: row }) => (
                <ListRow
                  title={row.title}
                  subtitle={row.subtitle}
                  value={row.balance}
                  testID={`ledger-row-${row.id}`}
                />
              )}
            />
          )}
          {ledger.pageCount > 1 ? (
            <View className="flex-row items-center justify-between gap-3">
              <Button
                label={copy.previousLabel}
                variant="secondary"
                size="sm"
                disabled={ledger.page <= 1}
                onPress={onLedgerPreviousPage}
              />
              <Text className="text-sm text-muted-foreground">{copy.pageLabel}</Text>
              <Button
                label={copy.nextLabel}
                variant="secondary"
                size="sm"
                disabled={ledger.page >= ledger.pageCount}
                onPress={onLedgerNextPage}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
