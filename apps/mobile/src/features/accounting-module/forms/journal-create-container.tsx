/**
 * Journal entry creation container. Only the container calls
 * `useTranslation`, API hooks, or `useLocale`; it builds
 * already-translated `copy` and passes it to the pure
 * `JournalCreateForm`. The feature never navigates: success and cancel
 * are callbacks and the route decides (e.g. open the new draft).
 *
 * Data:
 * - Postable accounts for the line picker:
 *   `GET .../accounts?postableOnly=true&pageSize=200`.
 * - Currency (for the amount's fraction digits):
 *   `GET .../reports/trial-balance` — the trial balance carries the
 *   organization's accounting currency; no currency is guessed.
 * - Create (online-only): `POST .../journal-entries`
 *   (`create:accounting`). The entry lands as DRAFT; posting is a
 *   separate action on the detail screen. A failed create surfaces
 *   the error in the form.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOrg } from '../../../providers/org-context';
import {
  EmptyState,
  ErrorState,
  Screen,
  SkeletonCard,
  showToast,
} from '../../../design-system';
import { fractionDigitsForCurrency } from '../lib/money';
import { serverErrorMessage } from '../../../lib/api-errors';
import {
  useAccounts,
  useCreateJournalEntry,
  useTrialBalance,
} from '../accounting-api';
import type { JournalEntryDto } from '../types';
import {
  JournalCreateForm,
  type JournalCreateCopy,
} from './journal-create-form';

export interface JournalCreateContainerProps {
  orgId?: string;
  onSuccess?: (entry: JournalEntryDto) => void;
  onCancel?: () => void;
}

export function JournalCreateContainer({
  orgId: orgIdProp,
  onSuccess,
  onCancel,
}: JournalCreateContainerProps) {
  const { t } = useTranslation();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;
  const [serverError, setServerError] = useState<string | null>(null);

  const accountsQuery = useAccounts(
    effectiveOrgId ?? '',
    { postableOnly: true, pageSize: 200 },
    { enabled: effectiveOrgId !== null },
  );
  const trialBalanceQuery = useTrialBalance(
    effectiveOrgId ?? '',
    {},
    { enabled: effectiveOrgId !== null },
  );
  const createMutation = useCreateJournalEntry(effectiveOrgId ?? '');

  const copy: JournalCreateCopy = useMemo(
    () => ({
      // No `journalCreate.*` keys exist in contracts locales yet; the
      // fallbacks below are the English copy until they are added.
      title: t('accounting:journalCreate.title'),
      description: t(
        'accounting:journalCreate.description',
      ),
      dateLabel: t('accounting:fields.date'),
      descriptionLabel: t('accounting:fields.description'),
      accountLabel: t('accounting:fields.account'),
      debitLabel: t('accounting:fields.debit'),
      creditLabel: t('accounting:fields.credit'),
      linesTitle: t('accounting:journalCreate.lines'),
      addLineLabel: t('accounting:journalCreate.addLine'),
      removeLineLabel: t('accounting:journalCreate.removeLine'),
      submitLabel: t('accounting:journalCreate.submit'),
      submittingLabel: t('accounting:journalCreate.submitting'),
      cancelLabel: t('accounting:actions.cancel'),
      unbalancedError: t(
        'accounting:journalCreate.unbalanced',
      ),
      invalidAmountError: t(
        'accounting:journalCreate.invalidAmount',
      ),
      selectAccountError: t(
        'accounting:journalCreate.selectAccount',
      ),
      minLinesError: t(
        'accounting:journalCreate.minLines',
      ),
      requiredError: t('common:validation.required'),
      onlineOnlyNote: t(
        'accounting:journalCreate.onlineOnly',
      ),
      unsavedTitle: t('common:unsavedChanges.title'),
      unsavedMessage: t(
        'common:unsavedChanges.message',
      ),
      unsavedDiscardLabel: t('common:actions.discard'),
      unsavedCancelLabel: t('common:actions.cancel', 'Cancel'),
    }),
    [t],
  );

  const accountOptions = useMemo(
    () =>
      (accountsQuery.data?.items ?? []).map((account) => ({
        value: account.id,
        label: `${account.code} ${account.name}`,
      })),
    [accountsQuery.data],
  );

  // The trial balance is only read for its currency; the form renders
  // without it (2 fraction digits) while it loads, and the server
  // still validates the amounts.
  const fractionDigits = trialBalanceQuery.data
    ? fractionDigitsForCurrency(trialBalanceQuery.data.currency)
    : 2;

  if (orgCtx.isLoading || accountsQuery.isPending) {
    return (
      <Screen testID="journal-create-screen" scrollable>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="journal-create-screen" scrollable>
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
  if (accountsQuery.isError || !accountsQuery.data) {
    return (
      <Screen testID="journal-create-screen" scrollable>
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void accountsQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <JournalCreateForm
      copy={copy}
      accountOptions={accountOptions}
      fractionDigits={fractionDigits}
      submitting={createMutation.isPending}
      serverError={serverError}
      onSubmit={(input) => {
        setServerError(null);
        createMutation.mutate(input, {
          onSuccess: (entry) => {
            showToast(t('accounting:msgs.JOURNAL_ENTRY_CREATED'));
            onSuccess?.(entry);
          },
          onError: (error) =>
            setServerError(
              serverErrorMessage(error, t, 'accounting') ??
                t('common:alertMsgs.unknownError'),
            ),
        });
      }}
      onCancel={() => onCancel?.()}
    />
  );
}
