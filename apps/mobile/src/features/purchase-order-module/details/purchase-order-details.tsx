/**
 * Purchase order detail container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted values and passes them
 * to the pure `PurchaseOrderDetailsView`. The feature never navigates:
 * back / receipt taps call callbacks and the route decides.
 *
 * Data: GET /purchaseOrder/organizations/{orgId}/purchase-orders/{id}
 * plus the order's receipts (GET .../purchase-orders/{id}/receipts —
 * the only receipt list the server offers).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { usePurchaseReceipts } from '../../purchase-receipt-module/purchase-receipt-api';
import { formatMinorAmount } from '../lib/format-money';
import { usePurchaseOrder } from '../purchase-order-api';
import {
  PurchaseOrderDetailsView,
  type PurchaseOrderDetailsCopy,
  type PurchaseOrderDetailsViewProps,
  type PurchaseOrderReceiptRow,
} from './purchase-order-details-view';

export interface PurchaseOrderDetailsProps {
  orgId: string;
  orderId: string;
  onBack: () => void;
  /** Receipt-row tap. The route decides the destination. */
  onOpenReceipt?: (receiptId: string) => void;
}

export function PurchaseOrderDetails({
  orgId,
  orderId,
  onBack,
  onOpenReceipt,
}: PurchaseOrderDetailsProps) {
  const { t } = useTranslation('purchase-order');
  const { t: tr } = useTranslation('purchase-receipt');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const orderQuery = usePurchaseOrder(orgId, orderId);
  const receiptsQuery = usePurchaseReceipts(orgId, orderId);

  const copy: PurchaseOrderDetailsCopy = {
    title: t('list.title'),
    notFound: t('details.notFound'),
    backLabel: t('actions.back'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    supplierLabel: t('details.supplier'),
    orderDateLabel: t('details.orderDate'),
    expectedDeliveryLabel: t('details.expectedDelivery'),
    paymentTermLabel: t('details.paymentTerm'),
    warehouseLabel: t('details.warehouse'),
    supplierReferenceLabel: t('details.supplierReference'),
    notesLabel: t('details.notes'),
    closeReasonLabel: t('details.closeReason'),
    amountsTitle: t('details.total'),
    subtotalLabel: t('details.subtotal'),
    discountLabel: t('details.discount'),
    taxLabel: t('details.tax'),
    totalLabel: t('details.total'),
    linesTitle: t('details.lines'),
    receiptsTitle: tr('ui.title'),
    receiptsEmpty: tr('ui.none'),
  };

  const order = useMemo<PurchaseOrderDetailsViewProps['order']>(() => {
    const data = orderQuery.data;
    if (!data) return null;
    const money = (minor: string) =>
      formatMinorAmount(minor, data.currency, locale);
    return {
      number: data.number,
      supplierName: data.partyName ?? t('details.supplier'),
      orderDate: data.orderDate,
      expectedDeliveryDate: data.expectedDeliveryDate,
      paymentTermName: data.paymentTermName,
      warehouseName: data.warehouseName ?? null,
      supplierReference: data.supplierReference,
      notes: data.notes,
      closeReason: data.closeReason,
      status: data.status,
      statusLabel: t(`labels.status.${data.status}`),
      subtotal: money(data.subtotalAmount),
      discount: money(data.discountAmount),
      tax: money(data.taxAmount),
      total: money(data.totalAmount),
      lines: data.lines.map((line) => ({
        id: line.id,
        title: line.itemName ?? t('lineFields.item'),
        subtitle: [
          `${t('lineFields.ordered')}: ${line.orderedQty}${line.unitSymbol ? ` ${line.unitSymbol}` : ''}`,
          `${t('lineFields.received')}: ${line.receivedBaseQty}`,
          line.locationName
            ? `${line.locationName}`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        total: money(line.lineTotalAmount),
      })),
    };
  }, [orderQuery.data, locale, t]);

  const receipts = useMemo<PurchaseOrderReceiptRow[]>(
    () =>
      (receiptsQuery.data?.items ?? []).map((receipt) => ({
        id: receipt.id,
        number: receipt.number,
        date: receipt.receiptDate,
        value: formatMinorAmount(receipt.totalValue, receipt.currency, locale),
        status: receipt.status,
        statusLabel: tr(`labels.status.${receipt.status}`),
        billStatusLabel: tr(`labels.billStatus.${receipt.billStatus}`),
      })),
    [receiptsQuery.data, locale, tr],
  );

  return (
    <PurchaseOrderDetailsView
      copy={copy}
      loading={orderQuery.isLoading}
      error={orderQuery.isError}
      onRetry={() => void orderQuery.refetch()}
      onBack={onBack}
      order={order}
      receiptsLoading={receiptsQuery.isLoading}
      receipts={receipts}
      onOpenReceipt={onOpenReceipt}
    />
  );
}
