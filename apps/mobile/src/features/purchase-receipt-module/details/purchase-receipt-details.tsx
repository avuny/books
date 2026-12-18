/**
 * Purchase receipt detail container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted values and passes them
 * to the pure `PurchaseReceiptDetailsView`. The feature never navigates:
 * back / create-bill taps call callbacks and the route decides.
 *
 * Data: GET /purchaseReceipt/organizations/{orgId}/purchase-receipts/{id}.
 * "Create bill" opens the vendor-bill form prefilled with this receipt
 * (the route passes the receipt + its order and supplier through).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { usePurchaseReturns } from '../../purchase-return-module/purchase-return-api';
import { usePurchaseReceipt } from '../purchase-receipt-api';
import {
  PurchaseReceiptDetailsView,
  type PurchaseReceiptDetailsCopy,
  type PurchaseReceiptDetailsViewProps,
  type PurchaseReceiptReturnRow,
} from './purchase-receipt-details-view';

export interface PurchaseReceiptDetailsProps {
  orgId: string;
  receiptId: string;
  onBack: () => void;
  /** Create-bill tap, with the receipt to bill. The route decides the destination. */
  onCreateBill?: (receiptId: string) => void;
  /** Return-row tap. The route decides the destination. */
  onOpenReturn?: (returnId: string) => void;
  /** New-return tap, with the receipt to return from. The route decides the destination. */
  onCreateReturn?: (receiptId: string) => void;
}

export function PurchaseReceiptDetails({
  orgId,
  receiptId,
  onBack,
  onCreateBill,
  onOpenReturn,
  onCreateReturn,
}: PurchaseReceiptDetailsProps) {
  const { t } = useTranslation('purchase-receipt');
  const { t: tpr } = useTranslation('purchase-return');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const receiptQuery = usePurchaseReceipt(orgId, receiptId);
  const returnsQuery = usePurchaseReturns(orgId, receiptId);

  const copy: PurchaseReceiptDetailsCopy = {
    title: t('ui.title'),
    notFound: t('errors.PURCHASE_RECEIPT_NOT_FOUND'),
    backLabel: t('ui.back'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    orderLabel: t('ui.purchaseOrder'),
    dateLabel: t('ui.date'),
    referenceLabel: t('ui.reference'),
    notesLabel: t('ui.notes'),
    billStatusLabel: t('ui.bill'),
    totalValueLabel: t('ui.value'),
    linesTitle: t('ui.lines'),
    createBillLabel: t('ui.createBill'),
    returnsTitle: t('ui.returns'),
    returnsEmpty: tpr('ui.none'),
    newReturnLabel: tpr('ui.new'),
    reversedLabel: t('labels.status.REVERSED'),
  };

  const receipt = useMemo<PurchaseReceiptDetailsViewProps['receipt']>(() => {
    const data = receiptQuery.data;
    if (!data) return null;
    const money = (minor: string) =>
      formatMinorAmount(minor, data.currency, locale);
    return {
      number: data.number,
      purchaseOrderNumber: data.purchaseOrderNumber ?? null,
      supplierName: data.partyName ?? t('ui.title'),
      receiptDate: data.receiptDate,
      supplierDeliveryReference: data.supplierDeliveryReference,
      notes: data.notes,
      status: data.status,
      statusLabel: t(`labels.status.${data.status}`),
      billStatus: data.billStatus,
      billStatusLabel: t(`labels.billStatus.${data.billStatus}`),
      totalValue: money(data.totalValue),
      reversedReason: data.reverseReason,
      lines: data.lines.map((line) => ({
        id: line.id,
        title: line.itemName ?? t('ui.item'),
        subtitle: [
          `${t('ui.received')}: ${line.receivedQty}${line.unitSymbol ? ` ${line.unitSymbol}` : ''}`,
          `${t('ui.rejected')}: ${line.rejectedQty}`,
          line.locationName ? line.locationName : null,
        ]
          .filter(Boolean)
          .join(' · '),
        value: money(line.receiptValue),
      })),
    };
  }, [receiptQuery.data, locale, t]);

  const returns = useMemo<PurchaseReceiptReturnRow[]>(
    () =>
      (returnsQuery.data?.items ?? []).map((returnDoc) => ({
        id: returnDoc.id,
        number: returnDoc.number,
        returnDate: returnDoc.returnDate,
        cost: formatMinorAmount(returnDoc.totalCost, returnDoc.currency, locale),
        status: returnDoc.status,
        statusLabel: tpr(`labels.status.${returnDoc.status}`),
      })),
    [returnsQuery.data, locale, tpr],
  );

  return (
    <PurchaseReceiptDetailsView
      copy={copy}
      loading={receiptQuery.isLoading}
      error={receiptQuery.isError}
      onRetry={() => void receiptQuery.refetch()}
      onBack={onBack}
      receipt={receipt}
      onCreateBill={
        onCreateBill ? () => onCreateBill(receiptId) : undefined
      }
      returnsLoading={returnsQuery.isLoading}
      returns={returns}
      onOpenReturn={onOpenReturn}
      onCreateReturn={
        onCreateReturn ? () => onCreateReturn(receiptId) : undefined
      }
    />
  );
}
