/**
 * Vendor bill detail container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted values and passes them
 * to the pure `VendorBillDetailsView`. The feature never navigates:
 * back / record-payment taps call callbacks and the route decides.
 *
 * Data: GET /vendorBill/organizations/{orgId}/vendor-bills/{id} plus the
 * bill's payments (see `useVendorBillPayments` — the bill's supplier's
 * payments, filtered to allocations naming this bill).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { useVendorBill, useVendorBillPayments } from '../vendor-bill-api';
import {
  VendorBillDetailsView,
  type VendorBillDetailsCopy,
  type VendorBillDetailsViewProps,
} from './vendor-bill-details-view';

export interface VendorBillDetailsProps {
  orgId: string;
  billId: string;
  onBack: () => void;
  /** Record-payment tap, with the bill to pay. The route decides the destination. */
  onRecordPayment?: (billId: string) => void;
  /** Payment-row tap. The route decides the destination. */
  onOpenPayment?: (paymentId: string) => void;
}

export function VendorBillDetails({
  orgId,
  billId,
  onBack,
  onRecordPayment,
  onOpenPayment,
}: VendorBillDetailsProps) {
  const { t } = useTranslation('vendor-bill');
  const { t: tp } = useTranslation('vendor-payment');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const billQuery = useVendorBill(orgId, billId);
  const paymentsQuery = useVendorBillPayments(orgId, billQuery.data);

  const copy: VendorBillDetailsCopy = {
    title: t('ui.title'),
    notFound: t('ui.notFound'),
    backLabel: t('ui.back'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    supplierLabel: t('ui.supplier'),
    invoiceNumberLabel: t('ui.invoiceNo'),
    invoiceDateLabel: t('ui.invoiceDate'),
    dueDateLabel: t('ui.dueDate'),
    paymentTermLabel: t('ui.paymentTerm'),
    notesLabel: t('ui.notes'),
    amountsTitle: t('ui.total'),
    subtotalLabel: t('ui.subtotal'),
    taxLabel: t('ui.taxTotal'),
    totalLabel: t('ui.grandTotal'),
    receivedValueLabel: t('ui.receivedValue'),
    varianceLabel: t('ui.variance'),
    paidLabel: t('ui.paid'),
    creditedLabel: t('ui.credited'),
    outstandingLabel: t('ui.outstanding'),
    paymentStatusLabel: t('ui.status'),
    linesTitle: t('ui.lines'),
    paymentsTitle: t('ui.payments.title'),
    paymentsDescription: t('ui.payments.description'),
    paymentsEmpty: t('ui.payments.none'),
    recordPaymentLabel: t('ui.payDialog.open', 'Record payment'),
    reversedLabel: t('labels.status.REVERSED'),
  };

  const bill = useMemo<VendorBillDetailsViewProps['bill']>(() => {
    const data = billQuery.data;
    if (!data) return null;
    const money = (minor: string) =>
      formatMinorAmount(minor, data.currency, locale);
    return {
      number: data.number,
      supplierName: data.partyName ?? t('ui.supplier'),
      supplierInvoiceNumber: data.supplierInvoiceNumber,
      invoiceDate: data.invoiceDate,
      dueDate: data.dueDate,
      paymentTermName: data.paymentTermName,
      notes: data.notes,
      status: data.status,
      statusLabel: t(`labels.status.${data.status}`),
      subtotal: money(data.subtotal),
      tax: money(data.taxAmount),
      total: money(data.total),
      receivedValue: money(data.receivedValue),
      variance: money(data.priceVariance),
      paid: money(data.paidAmount),
      credited: money(data.creditedAmount),
      outstanding: money(data.outstandingAmount),
      paymentStatus: data.paymentStatus,
      paymentStatusLabel: data.paymentStatus
        ? tp(`labels.paymentStatus.${data.paymentStatus}`)
        : null,
      reversedReason: data.reverseReason
        ? t('ui.reversedWhy').replace('{reason}', data.reverseReason)
        : null,
      lines: data.lines.map((line) => ({
        id: line.id,
        title: line.itemName ?? t('ui.item'),
        subtitle: [
          `${t('ui.qty')}: ${line.billedQty}${line.unitSymbol ? ` ${line.unitSymbol}` : ''}`,
          line.purchaseReceiptNumber
            ? `${t('ui.receipt')}: ${line.purchaseReceiptNumber}`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        total: money(line.lineTotal),
      })),
    };
  }, [billQuery.data, locale, t, tp]);

  const payments = useMemo(
    () =>
      paymentsQuery.rows.map(({ payment, allocatedMinor }) => ({
        id: payment.id,
        number: payment.number,
        date: payment.paymentDate,
        methodLabel: tp(`labels.method.${payment.method}`),
        allocated: formatMinorAmount(
          allocatedMinor,
          payment.currency,
          locale,
        ),
        status: payment.status,
        statusLabel: tp(`labels.status.${payment.status}`),
      })),
    [paymentsQuery.rows, locale, tp],
  );

  return (
    <VendorBillDetailsView
      copy={copy}
      loading={billQuery.isLoading}
      error={billQuery.isError}
      onRetry={() => void billQuery.refetch()}
      onBack={onBack}
      bill={bill}
      paymentsLoading={paymentsQuery.isLoading}
      payments={payments}
      onRecordPayment={() => onRecordPayment?.(billId)}
      onOpenPayment={onOpenPayment}
    />
  );
}
