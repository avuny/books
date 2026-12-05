/**
 * Vendor detail container. Only the container calls `useTranslation`
 * and API hooks; it builds already-translated `copy` and passes it to
 * the pure `VendorDetailsView`. The feature never navigates.
 *
 * Data: GET /party/organizations/{orgId}/parties/{partyId} plus the
 * vendor's bills (GET .../vendor-bills?partyId=). The outstanding total
 * is the exact BigInt sum of the bills' outstanding amounts — never a
 * float sum.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { useVendorBills } from '../vendor-bill-api';
import { useVendor } from './vendor-api';
import {
  VendorDetailsView,
  type VendorBillSummaryRow,
  type VendorDetailsCopy,
} from './vendor-details-view';

export interface VendorDetailsProps {
  orgId: string;
  partyId: string;
  onBack: () => void;
  /** Bill-row tap. The route decides the destination. */
  onOpenBill?: (billId: string) => void;
  /** Record-payment tap. The route decides the destination (the
   * record screen, prefilled with this vendor). */
  onRecordPayment?: (partyId: string) => void;
}

export function VendorDetails({
  orgId,
  partyId,
  onBack,
  onOpenBill,
  onRecordPayment,
}: VendorDetailsProps) {
  const { t } = useTranslation('party');
  const { t: tv } = useTranslation('vendor-bill');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();

  const vendorQuery = useVendor(orgId, partyId);
  const billsQuery = useVendorBills(orgId, { partyId });

  const copy: VendorDetailsCopy = {
    title: t('list.VENDOR.title'),
    notFound: t('errors.PARTY_NOT_FOUND'),
    backLabel: t('details.back.VENDOR'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    contactTitle: t('contacts.emails.title'),
    emailLabel: t('fields.email.label'),
    phoneLabel: t('fields.phone.label'),
    addressLabel: t('fields.addressLine1.label'),
    taxNumberLabel: t('fields.taxNumber.label'),
    websiteLabel: t('fields.website.label'),
    notesLabel: t('fields.notes.label'),
    billsTitle: tv('ui.title'),
    billsEmpty: tv('ui.none'),
    totalOutstandingLabel: tv('ui.outstanding'),
    // Same key the bill details screen uses; `ui.payDialog.open`
    // has no entry in the vendor-bill locale yet, so this renders
    // the fallback in both languages (contracts follow-up, TODO.md).
    recordPaymentLabel: tv('ui.payDialog.open', 'Record payment'),
  };

  const vendor = useMemo(() => {
    const data = vendorQuery.data;
    if (!data) return null;
    return {
      displayName: data.displayName,
      legalName: data.legalName,
      taxNumber: data.taxNumber,
      website: data.website,
      notes: data.notes,
      emails: data.emails,
      phones: data.phones,
      addresses: data.addresses.map((address) => ({
        id: address.id,
        label: address.label,
        lines: [
          address.addressLine1,
          address.addressLine2,
          [address.city, address.state, address.postalCode]
            .filter(Boolean)
            .join(' '),
          address.countryCode,
        ]
          .filter(Boolean)
          .join(', '),
      })),
    };
  }, [vendorQuery.data]);

  const bills = useMemo<VendorBillSummaryRow[]>(
    () =>
      (billsQuery.data?.items ?? []).map((bill) => ({
        id: bill.id,
        number: bill.number,
        invoiceDate: bill.invoiceDate,
        total: formatMinorAmount(bill.total, bill.currency, locale),
        outstanding: formatMinorAmount(
          bill.outstandingAmount,
          bill.currency,
          locale,
        ),
        status: bill.status,
        statusLabel: tv(`labels.status.${bill.status}`),
      })),
    [billsQuery.data, locale, tv],
  );

  const totalOutstanding = useMemo<string | null>(() => {
    const items = billsQuery.data?.items ?? [];
    if (items.length === 0) return null;
    const currency = items[0].currency;
    // Only sum when every bill shares the currency; mixed currencies
    // have no single meaningful total.
    if (!items.every((bill) => bill.currency === currency)) return null;
    const sum = items.reduce(
      (acc, bill) => acc + BigInt(bill.outstandingAmount),
      0n,
    );
    return formatMinorAmount(sum.toString(), currency, locale);
  }, [billsQuery.data, locale]);

  return (
    <VendorDetailsView
      copy={copy}
      loading={vendorQuery.isLoading}
      error={vendorQuery.isError}
      onRetry={() => void vendorQuery.refetch()}
      onBack={onBack}
      vendor={vendor}
      billsLoading={billsQuery.isLoading}
      bills={bills}
      totalOutstanding={totalOutstanding}
      onOpenBill={onOpenBill}
      onRecordPayment={
        onRecordPayment ? () => onRecordPayment(partyId) : undefined
      }
      canRecordPayment={(billsQuery.data?.items ?? []).some(
        (bill) =>
          bill.status === 'POSTED' && BigInt(bill.outstandingAmount) > 0n,
      )}
    />
  );
}
