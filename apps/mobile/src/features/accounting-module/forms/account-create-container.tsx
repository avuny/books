/**
 * Account creation container. Only the container calls `useTranslation`
 * or API hooks; it builds already-translated `copy` and passes it to
 * the pure `AccountCreateForm`. The feature never navigates: success
 * and cancel are callbacks and the route decides (e.g. open the new
 * account's detail).
 *
 * Data:
 * - Chart (one page, for the parent picker):
 *   `GET .../accounts?pageSize=200`.
 * - Create (online-only): `POST .../accounts` (`create:accounting`).
 *   A failed create surfaces the error in the form.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ACCOUNT_TYPES } from '@avuny/contracts/accounting';
import { useOrg } from '../../../providers/org-context';
import {
  EmptyState,
  ErrorState,
  Screen,
  SkeletonCard,
  showToast,
} from '../../../design-system';
import { useAccounts, useCreateAccount } from '../accounting-api';
import { serverErrorMessage } from '../../../lib/api-errors';
import type { AccountDto } from '../types';
import {
  AccountCreateForm,
  type AccountCreateCopy,
} from './account-create-form';

export interface AccountCreateContainerProps {
  orgId?: string;
  onSuccess?: (account: AccountDto) => void;
  onCancel?: () => void;
}

export function AccountCreateContainer({
  orgId: orgIdProp,
  onSuccess,
  onCancel,
}: AccountCreateContainerProps) {
  const { t } = useTranslation();
  const orgCtx = useOrg();
  const effectiveOrgId = orgIdProp ?? orgCtx.orgId ?? null;
  const [serverError, setServerError] = useState<string | null>(null);

  const accountsQuery = useAccounts(
    effectiveOrgId ?? '',
    { pageSize: 200 },
    { enabled: effectiveOrgId !== null },
  );
  const createMutation = useCreateAccount(effectiveOrgId ?? '');

  const copy: AccountCreateCopy = useMemo(
    () => ({
      title: t('accounting:create.title'),
      description: t('accounting:create.description'),
      codeLabel: t('accounting:fields.code'),
      nameLabel: t('accounting:fields.name'),
      descriptionLabel: t('accounting:fields.description'),
      typeLabel: t('accounting:fields.type'),
      parentLabel: t('accounting:fields.parent'),
      parentNoneLabel: t('accounting:accountCreate.parentNone'),
      allowPostingLabel: t('accounting:fields.allowPosting'),
      yesLabel: t('accounting:accountCreate.yes'),
      noLabel: t('accounting:accountCreate.no'),
      submitLabel: t('accounting:create.submitLabel'),
      submittingLabel: t('accounting:create.submittingLabel'),
      cancelLabel: t('accounting:actions.cancel'),
      typeRequiredError: t(
        'accounting:accountCreate.typeRequired',
      ),
      onlineOnlyNote: t(
        'accounting:accountCreate.onlineOnly',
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

  const typeLabels: Record<string, string> = useMemo(
    () => ({
      ASSET: t('accounting:labels.accountTypes.ASSET'),
      LIABILITY: t('accounting:labels.accountTypes.LIABILITY'),
      EQUITY: t('accounting:labels.accountTypes.EQUITY'),
      REVENUE: t('accounting:labels.accountTypes.REVENUE'),
      EXPENSE: t('accounting:labels.accountTypes.EXPENSE'),
    }),
    [t],
  );

  const typeOptions = useMemo(
    () =>
      ACCOUNT_TYPES.map((type) => ({
        value: type,
        label: typeLabels[type] ?? type,
      })),
    [typeLabels],
  );

  if (orgCtx.isLoading || accountsQuery.isPending) {
    return (
      <Screen testID="account-create-screen" scrollable>
        <SkeletonCard />
        <SkeletonCard />
      </Screen>
    );
  }
  if (orgCtx.isError || !effectiveOrgId) {
    return (
      <Screen testID="account-create-screen" scrollable>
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
      <Screen testID="account-create-screen" scrollable>
        <ErrorState
          message={t('common:alertMsgs.unknownError')}
          retryLabel={t('dashboard:ui.retry')}
          onRetry={() => void accountsQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <AccountCreateForm
      copy={copy}
      accounts={accountsQuery.data.items}
      typeOptions={typeOptions}
      submitting={createMutation.isPending}
      serverError={serverError}
      onSubmit={(input) => {
        setServerError(null);
        createMutation.mutate(input, {
          onSuccess: (account) => {
            showToast(t('accounting:msgs.ACCOUNT_CREATED'));
            onSuccess?.(account);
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
