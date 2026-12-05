/**
 * Purchase receipt list container (receipts of one purchase order).
 * Only the container calls `useTranslation`, API hooks or navigation
 * callbacks; it builds already-translated `copy` and already-formatted
 * rows and passes them to the pure `PurchaseReceiptListView`. The feature
 * never navigates: taps call `onOpenReceipt` and the route decides.
 *
 * Data: GET /purchaseReceipt/organizations/{orgId}/purchase-orders/{orderId}/receipts
 * — the only receipt list the server offers. There is no global receipt
 * list endpoint, so this screen always takes an order.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { usePurchaseReceipts } from '../purchase-receipt-api';
import {
  PurchaseReceiptListView,
  type PurchaseReceiptListCopy,
  type PurchaseReceiptListRow,
} from './purchase-receipt-list-view';

export interface PurchaseReceiptListProps {
  orgId: string;
  orderId: string;
  /** Order number for the header subtitle. */
  orderNumber?: string;
  /** Receipt tap. The route decides the destination. */
  onOpenReceipt?: (receiptId: string) => void;
  onBack?: () => void;
}

export function PurchaseReceiptList({
  orgId,
  orderId,
  orderNumber,
  onOpenReceipt,
  onBack,
}: PurchaseReceiptListProps) {
  const { t } = useTranslation('purchase-receipt');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const query = usePurchaseReceipts(orgId, orderId);

  const copy: PurchaseReceiptListCopy = {
    title: t('ui.title'),
    subtitle: orderNumber ?? '',
    emptyTitle: t('ui.none'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
  };

  const rows = useMemo<PurchaseReceiptListRow[]>(
    () =>
      (query.data?.items ?? []).map((receipt) => ({
        id: receipt.id,
        number: receipt.number,
        receiptDate: receipt.receiptDate,
        value: formatMinorAmount(receipt.totalValue, receipt.currency, locale),
        status: receipt.status,
        statusLabel: t(`labels.status.${receipt.status}`),
        billStatusLabel: t(`labels.billStatus.${receipt.billStatus}`),
      })),
    [query.data, locale, t],
  );

  return (
    <PurchaseReceiptListView
      copy={copy}
      rows={rows}
      loading={query.isLoading}
      error={query.isError}
      onRetry={() => void query.refetch()}
      onOpenReceipt={(receiptId) => onOpenReceipt?.(receiptId)}
      onBack={onBack}
      // No `ui.back` key exists in the purchase-receipt namespace; the
      // English fallback is used until contracts gains one.
      backLabel={t('ui.back')}
    />
  );
}
