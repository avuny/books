/**
 * Banking / cash accounts container. Only the container calls
 * `useTranslation`, API hooks, or `useLocale`; it builds
 * already-translated `copy` and already-formatted balances and passes
 * them to the pure `BankingView`. The feature never navigates: taps
 * call `onOpenAccount` and the route decides (the destination is the
 * account detail screen).
 *
 * Data:
 * - Accounts: `GET /accounting/organizations/{orgId}/accounts`
 *   (pageSize 200 — the whole chart), filtered to the `CASH` / `BANK`
 *   subtrees (see `lib/account-tree.ts`).
 * - Balances: `GET .../reports/trial-balance?includeZero=true`.
 *   Totals are the exact BigInt sum of the postable accounts in each
 *   subtree; when any balance is unknown the total is unknown ("—"),
 *   never a partial sum presented as a total.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  EmptyState,
  ErrorState,
  Screen,
  SkeletonCard,
} from '../../../design-system';
import { formatAccountingMoney, sumMinor, trialBalanceSigned } from '../lib/money';
import {
  balanceForAccount,
  cashAndBankAccounts,
  subtreeBalance,
} from '../lib/account-tree';
import { useAccounts, useTrialBalance } from '../accounting-api';
import { BankingView, type BankingCopy, type BankingRow } from './banking-view';

export interface BankingContainerProps {
  orgId?: string;
  onOpenAccount?: (accountId: string) => void;
}

export function BankingContainer({
  orgId: orgIdProp,
  onOpenAccount,
}: BankingContainerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const accountsQuery = useAccounts(
    effectiveOrgId ?? '',
    { pageSize: 200 },
    { enabled: effectiveOrgId !== null },
  );
  const trialBalanceQuery = useTrialBalance(
    effectiveOrgId ?? '',
    { includeZero: true },
    { enabled: effectiveOrgId !== null },
  );

  const copy: BankingCopy = useMemo(
    () => ({
      // No `banking.*` keys exist in contracts locales yet; the
      // fallbacks below are the English copy until they are added.
      title: t('accounting:banking.title'),
      description: t(
        'accounting:banking.description',
      ),
      cashTitle: t('accounting:labels.accounts.CASH'),
      bankTitle: t('accounting:labels.accounts.BANK'),
      totalCashLabel: t('accounting:banking.totalCash'),
      totalBankLabel: t('accounting:banking.totalBank'),
      emptyTitle: t('accounting:banking.emptyTitle'),
      emptyDescription: t(
        'accounting:banking.emptyDescription',
      ),
      unknownBalance: t('accounting:details.none'),
    }),
    [t],
  );

  const { cashRows, bankRows, totalCash, totalBank } = useMemo(() => {
    const items = accountsQuery.data?.items ?? [];
    const trialBalance = trialBalanceQuery.data;
    const currency = trialBalance?.currency;
    const { cash, bank } = cashAndBankAccounts(items);

    const toRow = (account: (typeof items)[number]): BankingRow => {
      const signed =
        trialBalance === undefined
          ? null
          : (balanceForAccount(account.id, trialBalance) ??
            (account.allowPosting
              ? null
              : subtreeBalance(account.id, items, trialBalance)));
      return {
        account,
        balance:
          signed !== null && currency !== undefined
            ? formatAccountingMoney(signed, currency, locale)
            : null,
      };
    };

    const totalOf = (accounts: (typeof items)[number][]): string | null => {
      if (trialBalance === undefined || currency === undefined) return null;
      const signed: string[] = [];
      for (const account of accounts) {
        if (!account.allowPosting) continue;
        const row = trialBalance.rows.find((r) => r.accountId === account.id);
        if (!row) return null;
        signed.push(
          trialBalanceSigned(row.debit, row.credit, row.normalBalance),
        );
      }
      return formatAccountingMoney(sumMinor(signed), currency, locale);
    };

    return {
      cashRows: cash.map(toRow),
      bankRows: bank.map(toRow),
      totalCash: totalOf(cash),
      totalBank: totalOf(bank),
    };
  }, [accountsQuery.data, trialBalanceQuery.data, locale]);

  if (orgCtx.isLoading || accountsQuery.isPending) {
    return (
      <Screen testID="banking-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="banking-screen">
        {orgCtx.isError ? (
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={t('dashboard:ui.retry')}
            onRetry={() => orgCtx.refetch()}
          />
        ) : (
          <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />
        )}
      </Screen>
    );
  }
  if (accountsQuery.isError || !accountsQuery.data) {
    return (
      <Screen testID="banking-screen">
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void accountsQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="banking-screen">
      <BankingView
        copy={copy}
        cashRows={cashRows}
        bankRows={bankRows}
        totalCash={totalCash}
        totalBank={totalBank}
        onOpenAccount={(accountId) => onOpenAccount?.(accountId)}
      />
    </Screen>
  );
}
