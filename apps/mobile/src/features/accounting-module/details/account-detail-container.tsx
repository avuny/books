/**
 * Account detail container. Only the container calls `useTranslation`,
 * API hooks, or `useLocale`; it builds already-translated `copy` and
 * already-formatted values and passes them to the pure
 * `AccountDetailView`. The feature never navigates: taps call
 * `onBack` / `onOpenAccount` and the route decides.
 *
 * Data:
 * - Account: `GET /accounting/organizations/{orgId}/accounts/{accountId}`.
 * - Chart (one page, for the parent name and children):
 *   `GET .../accounts?pageSize=200`.
 * - Balance: `GET .../reports/trial-balance?includeZero=true` — the
 *   account's own row, or its rolled-up `groups` row for a parent.
 * - Ledger (postable accounts only):
 *   `GET .../reports/general-ledger?accountId=...` — lines, running
 *   balances and totals all come from the server.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  subtreeBalance,
} from '../lib/account-tree';
import {
  useAccount,
  useAccounts,
  useGeneralLedger,
  useTrialBalance,
} from '../accounting-api';
import {
  AccountDetailView,
  type AccountChildRow,
  type AccountDetailCopy,
  type AccountLedgerRow,
} from './account-detail-view';

export interface AccountDetailContainerProps {
  orgId?: string;
  accountId: string;
  onBack?: () => void;
  onOpenAccount?: (accountId: string) => void;
}

export function AccountDetailContainer({
  orgId: orgIdProp,
  accountId,
  onBack,
  onOpenAccount,
}: AccountDetailContainerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;
  const [ledgerPage, setLedgerPage] = useState(1);

  const accountQuery = useAccount(effectiveOrgId ?? '', accountId, {
    enabled: effectiveOrgId !== null,
  });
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
  const ledgerQuery = useGeneralLedger(
    effectiveOrgId ?? '',
    { accountId, page: ledgerPage },
    {
      enabled:
        effectiveOrgId !== null && accountQuery.data?.allowPosting === true,
    },
  );

  const copy: AccountDetailCopy = useMemo(
    () => ({
      backLabel: t('accounting:details.back'),
      systemLabel: t('accounting:details.system'),
      // No `accountDetail.*` keys exist in contracts locales yet; the
      // fallbacks below are the English copy until they are added.
      balanceLabel: t('accounting:table.balance'),
      typeLabel: t('accounting:fields.type'),
      normalBalanceLabel: t('accounting:fields.normalBalance'),
      parentLabel: t('accounting:fields.parent'),
      allowPostingLabel: t('accounting:fields.allowPosting'),
      yesLabel: t('accounting:accountDetail.yes'),
      noLabel: t('accounting:accountDetail.no'),
      createdLabel: t('accounting:details.createdAt'),
      updatedLabel: t('accounting:details.updatedAt'),
      childrenTitle: t('accounting:accountDetail.children'),
      ledgerTitle: t('accounting:labels.reports.generalLedger'),
      openingBalanceLabel: t('accounting:labels.reports.openingBalance'),
      closingBalanceLabel: t('accounting:labels.reports.closingBalance'),
      totalDebitLabel: t('accounting:labels.reports.totalDebit'),
      totalCreditLabel: t('accounting:labels.reports.totalCredit'),
      emptyLedgerTitle: t(
        'accounting:accountDetail.emptyLedger',
      ),
      unknownBalance: t('accounting:details.none'),
      previousLabel: t('accounting:pagination.previous'),
      nextLabel: t('accounting:pagination.next'),
      pageLabel: t('accounting:pagination.pageOf', 'Page {page} of {pageCount}')
        .replace('{page}', String(ledgerQuery.data?.page ?? ledgerPage))
        .replace(
          '{pageCount}',
          String(
            ledgerQuery.data
              ? Math.max(
                  1,
                  Math.ceil(ledgerQuery.data.total / ledgerQuery.data.pageSize),
                )
              : 1,
          ),
        ),
    }),
    [t, ledgerQuery.data, ledgerPage],
  );

  const typeLabelOf = (type: string): string => {
    switch (type) {
      case 'ASSET':
        return t('accounting:labels.accountTypes.ASSET');
      case 'LIABILITY':
        return t('accounting:labels.accountTypes.LIABILITY');
      case 'EQUITY':
        return t('accounting:labels.accountTypes.EQUITY');
      case 'REVENUE':
        return t('accounting:labels.accountTypes.REVENUE');
      case 'EXPENSE':
        return t('accounting:labels.accountTypes.EXPENSE');
      default:
        return type;
    }
  };
  const normalBalanceLabelOf = (normalBalance: string): string => {
    switch (normalBalance) {
      case 'DEBIT':
        return t('accounting:labels.normalBalances.DEBIT');
      case 'CREDIT':
        return t('accounting:labels.normalBalances.CREDIT');
      default:
        return normalBalance;
    }
  };

  const viewData = useMemo(() => {
    const account = accountQuery.data;
    if (!account) return null;
    const items = accountsQuery.data?.items ?? [];
    const trialBalance = trialBalanceQuery.data;
    const currency = trialBalance?.currency;
    const signed =
      trialBalance === undefined
        ? null
        : (balanceForAccount(account.id, trialBalance) ??
          (account.allowPosting
            ? null
            : subtreeBalance(account.id, items, trialBalance)));
    const balance =
      signed !== null && currency !== undefined
        ? formatAccountingMoney(signed, currency, locale)
        : null;
    const parentName =
      account.parentId === null
        ? null
        : (items.find((a) => a.id === account.parentId)?.name ?? null);
    const children: AccountChildRow[] = items
      .filter((a) => a.parentId === account.id)
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
      .map((child) => {
        const childSigned =
          trialBalance === undefined
            ? null
            : (balanceForAccount(child.id, trialBalance) ??
              (child.allowPosting
                ? null
                : subtreeBalance(child.id, items, trialBalance)));
        return {
          account: child,
          typeLabel: typeLabelOf(child.type),
          balance:
            childSigned !== null && currency !== undefined
              ? formatAccountingMoney(childSigned, currency, locale)
              : null,
        };
      });
    const ledgerData = ledgerQuery.data;
    const ledger = ledgerData
      ? {
          openingBalance: formatAccountingMoney(
            ledgerData.openingBalance,
            ledgerData.currency,
            locale,
          ),
          closingBalance: formatAccountingMoney(
            ledgerData.closingBalance,
            ledgerData.currency,
            locale,
          ),
          totalDebit: formatAccountingMoney(
            ledgerData.totalDebit,
            ledgerData.currency,
            locale,
          ),
          totalCredit: formatAccountingMoney(
            ledgerData.totalCredit,
            ledgerData.currency,
            locale,
          ),
          rows: ledgerData.lines.map(
            (line, index): AccountLedgerRow => ({
              id: `${line.entryId}:${index}`,
              title: line.entryNumber,
              subtitle: [
                line.date,
                line.description ?? line.sourceRef ?? '',
                line.debit !== '0'
                  ? `${t('accounting:fields.debit')} ${formatAccountingMoney(line.debit, ledgerData.currency, locale)}`
                  : `${t('accounting:fields.credit')} ${formatAccountingMoney(line.credit, ledgerData.currency, locale)}`,
              ]
                .filter(Boolean)
                .join(' · '),
              balance: formatAccountingMoney(
                line.balance,
                ledgerData.currency,
                locale,
              ),
            }),
          ),
          page: ledgerData.page,
          pageCount: Math.max(
            1,
            Math.ceil(ledgerData.total / ledgerData.pageSize),
          ),
        }
      : null;
    return { account, balance, parentName, children, ledger };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    accountQuery.data,
    accountsQuery.data,
    trialBalanceQuery.data,
    ledgerQuery.data,
    locale,
    t,
  ]);

  if (orgCtx.isLoading || accountQuery.isPending) {
    return (
      <Screen testID="account-detail-screen" scrollable>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="account-detail-screen" scrollable>
        {orgCtx.isError ? (
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={t('dashboard:ui.retry')}
            onRetry={() => orgCtx.refetch()}
          />
        ) : (
          <EmptyState title={t('accounting:empty.title')} />
        )}
      </Screen>
    );
  }
  if (accountQuery.isError || !accountQuery.data || !viewData) {
    return (
      <Screen testID="account-detail-screen" scrollable>
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void accountQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="account-detail-screen" scrollable>
      <AccountDetailView
        copy={copy}
        account={viewData.account}
        typeLabel={typeLabelOf(viewData.account.type)}
        normalBalanceLabel={normalBalanceLabelOf(viewData.account.normalBalance)}
        parentName={viewData.parentName}
        balance={viewData.balance}
        children={viewData.children}
        ledger={viewData.ledger}
        onBack={() => onBack?.()}
        onOpenAccount={(id) => onOpenAccount?.(id)}
        onLedgerPreviousPage={() => setLedgerPage((p) => Math.max(1, p - 1))}
        onLedgerNextPage={() =>
          setLedgerPage((p) =>
            Math.min(viewData.ledger?.pageCount ?? 1, p + 1),
          )
        }
      />
    </Screen>
  );
}
