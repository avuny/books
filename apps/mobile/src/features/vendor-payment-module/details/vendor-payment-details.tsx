/**
 * Vendor payment detail container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted values and passes them
 * to the pure `VendorPaymentDetailsView`. The feature never navigates:
 * back / bill taps call callbacks and the route decides.
 *
 * Data: GET /vendorPayment/organizations/{orgId}/vendor-payments/{id}.
 * Copy: the `vendor-payment` namespace has no `ui` section, so labels
 * come from the vendor-bill namespace's payments keys where they exist
 * (`ui.payments.*`) and from `vendor-payment:labels.*`; the reference
 * label has no contracts key and uses an English fallback (see TODO.md).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { useVendorPayment } from '../vendor-payment-api';
import {
  VendorPaymentDetailsView,
  type VendorPaymentDetailsCopy,
  type VendorPaymentDetailsViewProps,
} from './vendor-payment-details-view';

export interface VendorPaymentDetailsProps {
  orgId: string;
  paymentId: string;
  onBack: () => void;
  /** Allocation-row tap, with the bill that was paid. The route decides the destination. */
  onOpenBill?: (billId: string) => void;
}

export function VendorPaymentDetails({
  orgId,
  paymentId,
  onBack,
  onOpenBill,
}: VendorPaymentDetailsProps) {
  const { t } = useTranslation('vendor-payment');
  const { t: tv } = useTranslation('vendor-bill');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const paymentQuery = useVendorPayment(orgId, paymentId);

  const copy: VendorPaymentDetailsCopy = {
    title: tv('ui.payments.title'),
    notFound: t('errors.VENDOR_PAYMENT_NOT_FOUND'),
    backLabel: tv('ui.back'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    supplierLabel: tv('ui.supplier'),
    dateLabel: tv('ui.payments.date'),
    methodLabel: tv('ui.payments.method'),
    referenceLabel: t('ui.reference'),
    notesLabel: tv('ui.notes'),
    amountLabel: tv('ui.payments.amount'),
    allocationsTitle: tv('ui.payments.bills'),
    reversedLabel: t('labels.status.REVERSED'),
  };

  const payment = useMemo<VendorPaymentDetailsViewProps['payment']>(() => {
    const data = paymentQuery.data;
    if (!data) return null;
    return {
      number: data.number,
      supplierName: data.partyName ?? tv('ui.supplier'),
      paymentDate: data.paymentDate,
      methodLabel: t(`labels.method.${data.method}`),
      referenceNumber: data.referenceNumber,
      notes: data.notes,
      amount: formatMinorAmount(data.amount, data.currency, locale),
      status: data.status,
      statusLabel: t(`labels.status.${data.status}`),
      reversedReason: data.reverseReason,
      allocations: data.allocations.map((allocation) => ({
        id: allocation.id,
        billId: allocation.vendorBillId,
        billNumber:
          allocation.vendorBillNumber ?? allocation.supplierInvoiceNumber ?? tv('ui.payments.bills'),
        amount: formatMinorAmount(allocation.amount, data.currency, locale),
      })),
    };
  }, [paymentQuery.data, locale, t, tv]);

  return (
    <VendorPaymentDetailsView
      copy={copy}
      loading={paymentQuery.isLoading}
      error={paymentQuery.isError}
      onRetry={() => void paymentQuery.refetch()}
      onBack={onBack}
      payment={payment}
      onOpenBill={onOpenBill}
    />
  );
}
