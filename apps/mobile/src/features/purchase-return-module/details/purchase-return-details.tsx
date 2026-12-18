/**
 * Purchase return detail container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted values and passes them
 * to the pure `PurchaseReturnDetailsView`. The feature never navigates:
 * back taps call `onBack` and the route decides.
 *
 * Data: GET /purchaseReturn/organizations/{orgId}/purchase-returns/{id}.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { usePurchaseReturn } from '../purchase-return-api';
import {
  PurchaseReturnDetailsView,
  type PurchaseReturnDetailsCopy,
  type PurchaseReturnDetailsViewProps,
} from './purchase-return-details-view';

export interface PurchaseReturnDetailsProps {
  orgId: string;
  returnId: string;
  onBack: () => void;
}

export function PurchaseReturnDetails({
  orgId,
  returnId,
  onBack,
}: PurchaseReturnDetailsProps) {
  const { t } = useTranslation('purchase-return');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const returnQuery = usePurchaseReturn(orgId, returnId);

  const copy: PurchaseReturnDetailsCopy = {
    title: t('ui.titleNoNumber'),
    notFound: t('errors.PURCHASE_RETURN_NOT_FOUND'),
    backLabel: t('ui.back'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    receiptLabel: t('ui.receipt'),
    dateLabel: t('ui.date'),
    reasonLabel: t('ui.reason'),
    notesLabel: t('ui.notes'),
    costLabel: t('ui.cost'),
    linesTitle: t('ui.lines'),
    costNote: t('ui.costNote'),
  };

  const returnDoc = useMemo<PurchaseReturnDetailsViewProps['returnDoc']>(() => {
    const data = returnQuery.data;
    if (!data) return null;
    return {
      number: data.number,
      purchaseReceiptNumber: data.purchaseReceiptNumber ?? null,
      supplierName: data.partyName ?? t('ui.titleNoNumber'),
      returnDate: data.returnDate,
      reason: data.reason,
      notes: data.notes,
      totalCost: formatMinorAmount(data.totalCost, data.currency, locale),
      status: data.status,
      statusLabel: t(`labels.status.${data.status}`),
      reversedReason: data.reverseReason,
      lines: data.lines.map((line) => ({
        id: line.id,
        title: line.itemName ?? t('ui.item'),
        subtitle: [
          `${t('ui.quantity')}: ${line.quantity}${line.unitSymbol ? ` ${line.unitSymbol}` : ''}`,
          `${t('ui.against')}: ${t(`labels.against.${line.against}`)}`,
          line.locationName ? line.locationName : null,
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    };
  }, [returnQuery.data, locale, t]);

  return (
    <PurchaseReturnDetailsView
      copy={copy}
      loading={returnQuery.isLoading}
      error={returnQuery.isError}
      onRetry={() => void returnQuery.refetch()}
      onBack={onBack}
      returnDoc={returnDoc}
    />
  );
}
