/**
 * Purchase return list container (returns of one purchase receipt).
 * Only the container calls `useTranslation`, API hooks or navigation
 * callbacks; it builds already-translated `copy` and already-formatted
 * rows and passes them to the pure `PurchaseReturnListView`. The feature
 * never navigates: taps call `onOpenReturn` and the route decides.
 *
 * Data: GET /purchaseReturn/organizations/{orgId}/purchase-receipts/{receiptId}/returns
 * — the only return list the server offers.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { usePurchaseReturns } from '../purchase-return-api';
import {
  PurchaseReturnListView,
  type PurchaseReturnListCopy,
  type PurchaseReturnListRow,
} from './purchase-return-list-view';

export interface PurchaseReturnListProps {
  orgId: string;
  receiptId: string;
  /** Receipt number for the header title. */
  receiptNumber?: string;
  /** Return tap. The route decides the destination. */
  onOpenReturn?: (returnId: string) => void;
  onBack?: () => void;
}

export function PurchaseReturnList({
  orgId,
  receiptId,
  receiptNumber,
  onOpenReturn,
  onBack,
}: PurchaseReturnListProps) {
  const { t } = useTranslation('purchase-return');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const query = usePurchaseReturns(orgId, receiptId);

  const copy: PurchaseReturnListCopy = {
    title: receiptNumber
      ? t('ui.title').replace('{number}', receiptNumber)
      : // No receipt number (standalone list): no `ui` key for a bare
        // title exists, so the English fallback is used.
        t('ui.titleNoNumber'),
    subtitle: t('ui.description'),
    emptyTitle: t('ui.none'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    backLabel: t('ui.back'),
  };

  const rows = useMemo<PurchaseReturnListRow[]>(
    () =>
      (query.data?.items ?? []).map((item) => ({
        id: item.id,
        number: item.number,
        returnDate: item.returnDate,
        cost: formatMinorAmount(item.totalCost, item.currency, locale),
        status: item.status,
        statusLabel: t(`labels.status.${item.status}`),
      })),
    [query.data, locale, t],
  );

  return (
    <PurchaseReturnListView
      copy={copy}
      rows={rows}
      loading={query.isLoading}
      error={query.isError}
      onRetry={() => void query.refetch()}
      onOpenReturn={(returnId) => onOpenReturn?.(returnId)}
      onBack={onBack}
    />
  );
}
