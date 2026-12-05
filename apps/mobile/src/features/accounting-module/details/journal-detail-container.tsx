/**
 * Journal entry detail container. Only the container calls
 * `useTranslation`, API hooks, or `useLocale`; it builds
 * already-translated `copy` and already-formatted values and passes
 * them to the pure `JournalDetailView`. The feature never navigates:
 * `onBack` is a callback and the route decides.
 *
 * Data:
 * - Entry: `GET /accounting/organizations/{orgId}/journal-entries/{entryId}`.
 * - Chart (one page, to resolve line `accountId`s to names):
 *   `GET .../accounts?pageSize=200`.
 * - Actions (online-only, server-enforced): post a DRAFT
 *   (`POST .../journal-entries/{entryId}/post`, `create:accounting`)
 *   and reverse a POSTED entry (`POST .../reverse`,
 *   `update:accounting`). A reversal writes a new entry with debits
 *   and credits swapped; the original is never edited. A failed
 *   action surfaces the server error message in the view.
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
import { serverErrorMessage } from '../../../lib/api-errors';
import { useMyPermissions } from '../../permissions-module/permissions-api';
import { hasPermission } from '../../permissions-module/lib/permissions';
import {
  useAccounts,
  useJournalEntry,
  usePostJournalEntry,
  useReverseJournalEntry,
} from '../accounting-api';
import {
  JournalDetailView,
  type JournalDetailCopy,
  type JournalDetailLine,
} from './journal-detail-view';

export interface JournalDetailContainerProps {
  orgId?: string;
  entryId: string;
  onBack?: () => void;
}

export function JournalDetailContainer({
  orgId: orgIdProp,
  entryId,
  onBack,
}: JournalDetailContainerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;
  const [actionError, setActionError] = useState<string | null>(null);
  const [postConfirmOpen, setPostConfirmOpen] = useState(false);
  const [reverseConfirmOpen, setReverseConfirmOpen] = useState(false);
  // Post / reverse buttons are offered only to callers holding the
  // keys the server routes check (`create:accounting` to post,
  // `update:accounting` to reverse — there is no grantable
  // journal-only key in the registry; `post_journal` /
  // `reverse_journal` are event-only). Fail closed while loading.
  const { data: permissions } = useMyPermissions(effectiveOrgId ?? '');
  const canPostPermission = hasPermission(permissions, 'create:accounting');
  const canReversePermission = hasPermission(
    permissions,
    'update:accounting',
  );

  const entryQuery = useJournalEntry(effectiveOrgId ?? '', entryId, {
    enabled: effectiveOrgId !== null,
  });
  const accountsQuery = useAccounts(
    effectiveOrgId ?? '',
    { pageSize: 200 },
    { enabled: effectiveOrgId !== null },
  );
  const postMutation = usePostJournalEntry(effectiveOrgId ?? '');
  const reverseMutation = useReverseJournalEntry(effectiveOrgId ?? '');
  // The DTO links reversals by id only; resolve the linked entries'
  // numbers so the detail shows "Reversal of JE-000001", not a UUID.
  const reversalOfQuery = useJournalEntry(
    effectiveOrgId ?? '',
    entryQuery.data?.reversalOfId ?? '',
    { enabled: effectiveOrgId !== null && entryQuery.data?.reversalOfId != null },
  );
  const reversedByQuery = useJournalEntry(
    effectiveOrgId ?? '',
    entryQuery.data?.reversedById ?? '',
    { enabled: effectiveOrgId !== null && entryQuery.data?.reversedById != null },
  );

  const copy: JournalDetailCopy = useMemo(
    () => ({
      backLabel: t('accounting:details.back'),
      dateLabel: t('accounting:fields.date'),
      descriptionLabel: t('accounting:fields.description'),
      sourceLabel: t('accounting:journalDetail.source'),
      totalDebitLabel: t('accounting:labels.reports.totalDebit'),
      totalCreditLabel: t('accounting:labels.reports.totalCredit'),
      linesTitle: t('accounting:journalDetail.lines'),
      postLabel: t('accounting:actions.post'),
      reverseLabel: t('accounting:actions.reverse'),
      postingLabel: t('accounting:journalDetail.posting'),
      reversingLabel: t('accounting:journalDetail.reversing'),
      reversalOfLabel: t('accounting:journalDetail.reversalOf'),
      reversedByLabel: t('accounting:journalDetail.reversedBy'),
      postedAtLabel: t('accounting:journalDetail.postedAt'),
      unknownLabel: t('accounting:details.none'),
      actionErrorLabel: t('common:status.error'),
      postConfirmTitle: t('accounting:journalDetail.postConfirmTitle'),
      postConfirmDescription: t(
        'accounting:journalDetail.postConfirmDescription',
      ),
      reverseConfirmTitle: t('accounting:journalDetail.reverseConfirmTitle'),
      reverseConfirmDescription: t(
        'accounting:journalDetail.reverseConfirmDescription',
      ),
      dialogConfirmLabel: t('common:actions.confirm', 'Confirm'),
      dialogCancelLabel: t('common:actions.cancel', 'Cancel'),
    }),
    [t],
  );

  const statusLabelOf = (status: string): string => {
    switch (status) {
      case 'DRAFT':
        return t('accounting:labels.journalStatuses.DRAFT');
      case 'POSTED':
        return t('accounting:labels.journalStatuses.POSTED');
      case 'REVERSED':
        return t('accounting:labels.journalStatuses.REVERSED');
      default:
        return status;
    }
  };
  const sourceLabelOf = (sourceType: string | null): string | null => {
    if (sourceType === null) return null;
    // Every key below exists in `accounting:labels.sourceTypes`
    // (contracts locales); an unknown server value falls back to the
    // value itself, never to a made-up label.
    switch (sourceType) {
      case 'manual':
        return t('accounting:labels.sourceTypes.manual');
      case 'item_opening':
        return t('accounting:labels.sourceTypes.item_opening');
      case 'opening_balances':
        return t('accounting:labels.sourceTypes.opening_balances');
      case 'goods_receipt':
        return t('accounting:labels.sourceTypes.goods_receipt');
      case 'supplier_invoice':
        return t('accounting:labels.sourceTypes.supplier_invoice');
      case 'purchase_invoice':
        return t('accounting:labels.sourceTypes.purchase_invoice');
      case 'supplier_return':
        return t('accounting:labels.sourceTypes.supplier_return');
      case 'supplier_credit_note':
        return t('accounting:labels.sourceTypes.supplier_credit_note');
      case 'supplier_return_goods':
        return t('accounting:labels.sourceTypes.supplier_return_goods');
      case 'landed_cost':
        return t('accounting:labels.sourceTypes.landed_cost');
      case 'sale_revenue':
        return t('accounting:labels.sourceTypes.sale_revenue');
      case 'sale_cost':
        return t('accounting:labels.sourceTypes.sale_cost');
      case 'sale_return_revenue':
        return t('accounting:labels.sourceTypes.sale_return_revenue');
      case 'sale_return_inventory':
        return t('accounting:labels.sourceTypes.sale_return_inventory');
      case 'inventory_adjustment':
        return t('accounting:labels.sourceTypes.inventory_adjustment');
      case 'customer_payment':
        return t('accounting:labels.sourceTypes.customer_payment');
      case 'supplier_payment':
        return t('accounting:labels.sourceTypes.supplier_payment');
      case 'customer_advance':
        return t('accounting:labels.sourceTypes.customer_advance');
      case 'supplier_advance':
        return t('accounting:labels.sourceTypes.supplier_advance');
      default:
        return sourceType;
    }
  };

  const viewData = useMemo(() => {
    const entry = entryQuery.data;
    if (!entry) return null;
    const money = (minor: string): string =>
      formatAccountingMoney(minor, entry.currency, locale);
    const accountById = new Map(
      (accountsQuery.data?.items ?? []).map((a) => [a.id, a]),
    );
    const lines: JournalDetailLine[] = entry.lines.map((line) => ({
      id: line.id,
      accountName:
        accountById.get(line.accountId)?.name ?? line.accountId,
      description: line.description,
      amount:
        line.debit !== '0'
          ? `${t('accounting:fields.debit')} ${money(line.debit)}`
          : line.credit !== '0'
            ? `${t('accounting:fields.credit')} ${money(line.credit)}`
            : money('0'),
    }));
    return {
      entry,
      lines,
      totalDebit: money(entry.totalDebit),
      totalCredit: money(entry.totalCredit),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryQuery.data, accountsQuery.data, locale, t]);

  if (orgCtx.isLoading || entryQuery.isPending) {
    return (
      <Screen testID="journal-detail-screen" scrollable>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="journal-detail-screen" scrollable>
        {orgCtx.isError ? (
          <ErrorState
            message={t('common:alertMsgs.unknownError')}
            retryLabel={t('dashboard:ui.retry')}
            onRetry={() => orgCtx.refetch()}
          />
        ) : (
          <EmptyState title={t('accounting:journalList.emptyTitle')} />
        )}
      </Screen>
    );
  }
  if (entryQuery.isError || !entryQuery.data || !viewData) {
    return (
      <Screen testID="journal-detail-screen" scrollable>
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void entryQuery.refetch()}
        />
      </Screen>
    );
  }

  const { entry } = viewData;
  return (
    <Screen testID="journal-detail-screen" scrollable>
      <JournalDetailView
        copy={copy}
        entryNumber={entry.entryNumber}
        date={entry.date}
        description={entry.description}
        status={entry.status}
        statusLabel={statusLabelOf(entry.status)}
        sourceLabel={sourceLabelOf(entry.sourceType)}
        totalDebit={viewData.totalDebit}
        totalCredit={viewData.totalCredit}
        lines={viewData.lines}
        reversalOfNumber={reversalOfQuery.data?.entryNumber ?? null}
        reversedByNumber={reversedByQuery.data?.entryNumber ?? null}
        postedAt={entry.postedAt}
        canPost={entry.status === 'DRAFT' && canPostPermission}
        canReverse={entry.status === 'POSTED' && canReversePermission}
        isPosting={postMutation.isPending}
        isReversing={reverseMutation.isPending}
        actionError={actionError}
        postConfirmOpen={postConfirmOpen}
        onPostConfirmOpenChange={setPostConfirmOpen}
        reverseConfirmOpen={reverseConfirmOpen}
        onReverseConfirmOpenChange={setReverseConfirmOpen}
        onBack={() => onBack?.()}
        onPost={() => {
          setActionError(null);
          postMutation.mutate(entry.id, {
            onError: (error) =>
              setActionError(
                serverErrorMessage(error, t, 'accounting') ??
                  t('common:alertMsgs.unknownError'),
              ),
          });
        }}
        onReverse={() => {
          setActionError(null);
          reverseMutation.mutate(
            { entryId: entry.id },
            {
              onError: (error) =>
                setActionError(
                  serverErrorMessage(error, t, 'accounting') ??
                    t('common:alertMsgs.unknownError'),
                ),
            },
          );
        }}
      />
    </Screen>
  );
}
