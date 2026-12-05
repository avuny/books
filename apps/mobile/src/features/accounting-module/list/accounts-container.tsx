/**
 * Chart-of-accounts container. Only the container calls `useTranslation`,
 * API hooks, or `useLocale`; it builds already-translated `copy` and
 * already-formatted balances and passes them to the pure `AccountsView`.
 * The feature never navigates: taps call `onOpenAccount` / `onNewAccount`
 * and the route decides.
 *
 * Data:
 * - Accounts: `GET /accounting/organizations/{orgId}/accounts`
 *   (pageSize 200 — the whole chart in one page), server-side search
 *   (committed on submit) and type filter.
 * - Balances: `GET .../reports/trial-balance?includeZero=true` — every
 *   postable account is reported, so a missing row is unknown, not zero.
 *   Group accounts take their rolled-up `groups` row.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ACCOUNT_TYPES, type AccountType } from '@avuny/contracts/accounting';
import { useLocale } from '../../../i18n/use-locale';
import { useOrg } from '../../../providers/org-context';
import {
  EmptyState,
  ErrorState,
  Screen,
  SkeletonCard,
} from '../../../design-system';
import { formatAccountingMoney } from '../lib/money';
import {
  balanceForAccount,
  buildAccountTree,
  flattenTree,
} from '../lib/account-tree';
import { useAccounts, useTrialBalance } from '../accounting-api';
import { AccountsView, type AccountsCopy, type ChartRow } from './accounts-view';

export interface AccountsContainerProps {
  orgId?: string;
  onOpenAccount?: (accountId: string) => void;
  onNewAccount?: () => void;
}

export function AccountsContainer({
  orgId: orgIdProp,
  onOpenAccount,
  onNewAccount,
}: AccountsContainerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [searchText, setSearchText] = useState('');
  const [committedSearch, setCommittedSearch] = useState('');
  const [selectedType, setSelectedType] = useState<AccountType | null>(null);

  const accountsQuery = useAccounts(
    effectiveOrgId ?? '',
    {
      pageSize: 200,
      search: committedSearch === '' ? undefined : committedSearch,
      type: selectedType ?? undefined,
    },
    { enabled: effectiveOrgId !== null },
  );
  // Balances are a second, independent read: the chart renders without
  // them (rows show "—") when this query is still loading or fails.
  const trialBalanceQuery = useTrialBalance(
    effectiveOrgId ?? '',
    { includeZero: true },
    { enabled: effectiveOrgId !== null },
  );

  const copy: AccountsCopy = useMemo(
    () => ({
      title: t('accounting:list.title'),
      description: t('accounting:list.description'),
      searchPlaceholder: t('accounting:list.search'),
      newAccountLabel: t('accounting:actions.create'),
      allTypesLabel: t('accounting:type.label', 'All types'),
      typeLabels: {
        ASSET: t('accounting:labels.accountTypes.ASSET'),
        LIABILITY: t('accounting:labels.accountTypes.LIABILITY'),
        EQUITY: t('accounting:labels.accountTypes.EQUITY'),
        REVENUE: t('accounting:labels.accountTypes.REVENUE'),
        EXPENSE: t('accounting:labels.accountTypes.EXPENSE'),
      },
      emptyTitle: t('accounting:empty.title'),
      emptyDescription: t('accounting:empty.description'),
      unknownBalance: t('accounting:details.none'),
    }),
    [t],
  );

  const typeOptions = useMemo(
    () => [
      { value: '', label: copy.allTypesLabel },
      ...ACCOUNT_TYPES.map((type) => ({
        value: type,
        label: copy.typeLabels[type],
      })),
    ],
    [copy],
  );

  const rows: ChartRow[] = useMemo(() => {
    const items = accountsQuery.data?.items ?? [];
    const trialBalance = trialBalanceQuery.data;
    const currency = trialBalance?.currency;
    return flattenTree(buildAccountTree(items)).map((node) => {
      const signed = trialBalance
        ? balanceForAccount(node.account.id, trialBalance)
        : null;
      return {
        account: node.account,
        depth: node.depth,
        balance:
          signed !== null && currency !== undefined
            ? formatAccountingMoney(signed, currency, locale)
            : null,
      };
    });
  }, [accountsQuery.data, trialBalanceQuery.data, locale]);

  if (orgCtx.isLoading) {
    return (
      <Screen testID="accounts-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="accounts-screen">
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
  if (accountsQuery.isPending) {
    return (
      <Screen testID="accounts-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (accountsQuery.isError || !accountsQuery.data) {
    return (
      <Screen testID="accounts-screen">
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void accountsQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="accounts-screen">
      <AccountsView
        copy={copy}
        rows={rows}
        search={searchText}
        onSearchChange={setSearchText}
        onSearchSubmit={() => setCommittedSearch(searchText.trim())}
        typeOptions={typeOptions}
        selectedType={selectedType}
        onSelectType={(value) => setSelectedType(value)}
        onOpenAccount={(accountId) => onOpenAccount?.(accountId)}
        onNewAccount={onNewAccount}
      />
    </Screen>
  );
}
