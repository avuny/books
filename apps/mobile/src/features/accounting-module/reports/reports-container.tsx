/**
 * Financial reports container. Only the container calls `useTranslation`,
 * API hooks, or `useLocale`; it builds already-translated `copy` and
 * already-formatted report sections and passes them to the pure
 * `ReportsView`. The feature never navigates.
 *
 * Data (all server figures, rendered as returned — the phone formats
 * amounts only):
 * - Trial balance: `GET .../reports/trial-balance?asOf=&includeZero=true`
 *   (postable rows + rolled-up groups; totals and `isBalanced` from
 *   the server).
 * - Profit & loss: `GET .../reports/profit-and-loss?from=&to=` — both
 *   dates are required server-side; defaults to the current month
 *   (1st → today).
 * - Balance sheet: `GET .../reports/balance-sheet?asOf=` — defaults
 *   to today.
 * Only the selected report's query is enabled. An invalid date range
 * is a 422 from the server and surfaces as the error state; dates are
 * validated client-side only for shape (YYYY-MM-DD).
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
import { formatAccountingMoney, trialBalanceSigned } from '../lib/money';
import {
  useBalanceSheet,
  useProfitAndLoss,
  useTrialBalance,
} from '../accounting-api';
import {
  ReportsView,
  type ReportId,
  type ReportSectionView,
  type ReportsCopy,
} from './reports-view';

export interface ReportsContainerProps {
  orgId?: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonthIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function ReportsContainer({ orgId: orgIdProp }: ReportsContainerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;

  const [selectedReport, setSelectedReport] = useState<ReportId>('trial-balance');
  const [fromText, setFromText] = useState(firstDayOfMonthIso());
  const [toText, setToText] = useState(todayIso());
  const [asOfText, setAsOfText] = useState(todayIso());
  const [committedFrom, setCommittedFrom] = useState(firstDayOfMonthIso());
  const [committedTo, setCommittedTo] = useState(todayIso());
  const [committedAsOf, setCommittedAsOf] = useState(todayIso());

  const trialBalanceQuery = useTrialBalance(
    effectiveOrgId ?? '',
    { asOf: committedAsOf, includeZero: true },
    { enabled: effectiveOrgId !== null && selectedReport === 'trial-balance' },
  );
  const profitAndLossQuery = useProfitAndLoss(
    effectiveOrgId ?? '',
    { from: committedFrom, to: committedTo },
    { enabled: effectiveOrgId !== null && selectedReport === 'profit-and-loss' },
  );
  const balanceSheetQuery = useBalanceSheet(
    effectiveOrgId ?? '',
    { asOf: committedAsOf },
    { enabled: effectiveOrgId !== null && selectedReport === 'balance-sheet' },
  );

  const copy: ReportsCopy = useMemo(
    () => ({
      // No `reports.*` screen keys exist in contracts locales yet;
      // the fallbacks below are the English copy until they are added.
      title: t('accounting:reports.title'),
      description: t(
        'accounting:reports.description',
      ),
      trialBalanceLabel: t('accounting:labels.reports.trialBalance'),
      profitAndLossLabel: t('accounting:labels.reports.profitAndLoss'),
      balanceSheetLabel: t('accounting:labels.reports.balanceSheet'),
      asOfLabel: t('accounting:reports.asOf'),
      fromLabel: t('accounting:reports.from'),
      toLabel: t('accounting:reports.to'),
      applyLabel: t('accounting:reports.apply'),
      balancedLabel: t('accounting:labels.reports.balanced'),
      notBalancedLabel: t('accounting:labels.reports.notBalanced'),
      dateHint: t(
        'accounting:reports.dateHint',
      ),
    }),
    [t],
  );

  const reportOptions = useMemo(
    () => [
      { value: 'trial-balance', label: copy.trialBalanceLabel },
      { value: 'profit-and-loss', label: copy.profitAndLossLabel },
      { value: 'balance-sheet', label: copy.balanceSheetLabel },
    ],
    [copy],
  );

  const { sections, balanced, isPending, isError, refetch } = useMemo(() => {
    const money = (minor: string, currency: string): string =>
      formatAccountingMoney(minor, currency, locale);
    if (selectedReport === 'trial-balance') {
      const data = trialBalanceQuery.data;
      if (!data) {
        return {
          sections: [] as ReportSectionView[],
          balanced: null as boolean | null,
          isPending: trialBalanceQuery.isPending,
          isError: trialBalanceQuery.isError,
          refetch: () => trialBalanceQuery.refetch(),
        };
      }
      const rowLabel = (row: {
        code: string;
        name: string;
        debit: string;
        credit: string;
        normalBalance: 'DEBIT' | 'CREDIT';
      }): { label: string; amount: string } => ({
        label: `${row.code} ${row.name}`,
        amount: money(
          trialBalanceSigned(row.debit, row.credit, row.normalBalance),
          data.currency,
        ),
      });
      return {
        sections: [
          {
            title: copy.trialBalanceLabel,
            rows: data.rows.map(rowLabel),
          },
          ...(data.groups.length > 0
            ? [
                {
                  title: t('accounting:reports.groups'),
                  rows: data.groups.map(rowLabel),
                },
              ]
            : []),
          {
            title: t('accounting:reports.totals'),
            rows: [
              {
                label: t('accounting:labels.reports.totalDebit'),
                amount: money(data.totalDebit, data.currency),
              },
              {
                label: t('accounting:labels.reports.totalCredit'),
                amount: money(data.totalCredit, data.currency),
              },
            ],
          },
        ] as ReportSectionView[],
        balanced: data.isBalanced,
        isPending: false,
        isError: false,
        refetch: () => trialBalanceQuery.refetch(),
      };
    }
    if (selectedReport === 'profit-and-loss') {
      const data = profitAndLossQuery.data;
      if (!data) {
        return {
          sections: [] as ReportSectionView[],
          balanced: null as boolean | null,
          isPending: profitAndLossQuery.isPending,
          isError: profitAndLossQuery.isError,
          refetch: () => profitAndLossQuery.refetch(),
        };
      }
      const line = (row: {
        code: string;
        name: string;
        amount: string;
      }): { label: string; amount: string } => ({
        label: `${row.code} ${row.name}`,
        amount: money(row.amount, data.currency),
      });
      return {
        sections: [
          {
            title: t('accounting:reports.revenue'),
            rows: data.revenue.map(line),
            totalLabel: t('accounting:labels.reports.netRevenue'),
            totalAmount: money(data.netRevenue, data.currency),
          },
          {
            title: t('accounting:labels.reports.costOfGoodsSold'),
            rows: data.costOfGoodsSold.map(line),
            totalLabel: t('accounting:labels.reports.costOfGoodsSold'),
            totalAmount: money(data.totalCostOfGoodsSold, data.currency),
          },
          {
            title: t('accounting:labels.reports.grossProfit'),
            rows: [
              {
                label: t('accounting:labels.reports.grossProfit'),
                amount: money(data.grossProfit, data.currency),
              },
            ],
          },
          {
            title: t('accounting:labels.reports.operatingExpenses'),
            rows: data.operatingExpenses.map(line),
            totalLabel: t('accounting:labels.reports.operatingExpenses'),
            totalAmount: money(data.totalOperatingExpenses, data.currency),
          },
          {
            title: t('accounting:labels.reports.netProfit'),
            rows: [
              {
                label: t('accounting:labels.reports.netProfit'),
                amount: money(data.netProfit, data.currency),
              },
            ],
          },
        ] as ReportSectionView[],
        balanced: null,
        isPending: false,
        isError: false,
        refetch: () => profitAndLossQuery.refetch(),
      };
    }
    const data = balanceSheetQuery.data;
    if (!data) {
      return {
        sections: [] as ReportSectionView[],
        balanced: null as boolean | null,
        isPending: balanceSheetQuery.isPending,
        isError: balanceSheetQuery.isError,
        refetch: () => balanceSheetQuery.refetch(),
      };
    }
    const line = (row: {
      code: string;
      name: string;
      amount: string;
    }): { label: string; amount: string } => ({
      label: `${row.code} ${row.name}`,
      amount: money(row.amount, data.currency),
    });
    const single = (
      title: string,
      label: string,
      amount: string,
    ): ReportSectionView => ({
      title,
      rows: [{ label, amount: money(amount, data.currency) }],
    });
    return {
      sections: [
        {
          title: t('accounting:labels.reports.currentAssets'),
          rows: data.currentAssets.lines.map(line),
          totalLabel: t('accounting:labels.reports.currentAssets'),
          totalAmount: money(data.currentAssets.total, data.currency),
        },
        {
          title: t('accounting:labels.reports.nonCurrentAssets'),
          rows: data.nonCurrentAssets.lines.map(line),
          totalLabel: t('accounting:labels.reports.nonCurrentAssets'),
          totalAmount: money(data.nonCurrentAssets.total, data.currency),
        },
        single(
          t('accounting:labels.reports.totalAssets'),
          t('accounting:labels.reports.totalAssets'),
          data.totalAssets,
        ),
        {
          title: t('accounting:labels.reports.currentLiabilities'),
          rows: data.currentLiabilities.lines.map(line),
          totalLabel: t('accounting:labels.reports.currentLiabilities'),
          totalAmount: money(data.currentLiabilities.total, data.currency),
        },
        {
          title: t('accounting:labels.reports.longTermLiabilities'),
          rows: data.longTermLiabilities.lines.map(line),
          totalLabel: t('accounting:labels.reports.longTermLiabilities'),
          totalAmount: money(data.longTermLiabilities.total, data.currency),
        },
        single(
          t('accounting:labels.reports.totalLiabilities'),
          t('accounting:labels.reports.totalLiabilities'),
          data.totalLiabilities,
        ),
        {
          title: t('accounting:labels.reports.equity'),
          rows: [
            ...data.equity.lines.map(line),
            {
              label: t('accounting:labels.reports.currentPeriodEarnings'),
              amount: money(data.equity.currentPeriodEarnings, data.currency),
            },
          ],
          totalLabel: t('accounting:labels.reports.equity'),
          totalAmount: money(data.equity.total, data.currency),
        },
        single(
          t('accounting:labels.reports.totalLiabilitiesAndEquity'),
          t('accounting:labels.reports.totalLiabilitiesAndEquity'),
          data.totalLiabilitiesAndEquity,
        ),
      ] as ReportSectionView[],
      balanced: data.isBalanced,
      isPending: false,
      isError: false,
      refetch: () => balanceSheetQuery.refetch(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedReport,
    trialBalanceQuery.data,
    trialBalanceQuery.isPending,
    trialBalanceQuery.isError,
    profitAndLossQuery.data,
    profitAndLossQuery.isPending,
    profitAndLossQuery.isError,
    balanceSheetQuery.data,
    balanceSheetQuery.isPending,
    balanceSheetQuery.isError,
    locale,
    copy,
    t,
  ]);

  const applyRange = (): void => {
    if (selectedReport === 'profit-and-loss') {
      if (ISO_DATE.test(fromText) && ISO_DATE.test(toText)) {
        setCommittedFrom(fromText);
        setCommittedTo(toText);
      }
      return;
    }
    if (asOfText === '' || ISO_DATE.test(asOfText)) {
      setCommittedAsOf(asOfText === '' ? todayIso() : asOfText);
    }
  };

  if (orgCtx.isLoading || isPending) {
    return (
      <Screen testID="reports-screen">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="reports-screen">
        {orgCtx.isError ? (
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={t('dashboard:ui.retry')}
            onRetry={() => orgCtx.refetch()}
          />
        ) : (
          <EmptyState title={copy.title} />
        )}
      </Screen>
    );
  }
  if (isError) {
    return (
      <Screen testID="reports-screen">
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="reports-screen">
      <ReportsView
        copy={copy}
        reportOptions={reportOptions}
        selectedReport={selectedReport}
        onSelectReport={setSelectedReport}
        from={fromText}
        to={toText}
        asOf={asOfText}
        onFromChange={setFromText}
        onToChange={setToText}
        onAsOfChange={setAsOfText}
        onApplyRange={applyRange}
        sections={sections}
        balanced={balanced}
      />
    </Screen>
  );
}
