/**
 * Vendor payment list container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted rows and passes them to
 * the pure `VendorPaymentListView`. The feature never navigates: taps call
 * `onOpenPayment` / `onCreate` and the route decides.
 *
 * Data: GET /vendorPayment/organizations/{orgId}/vendor-payments?status=
 * (server filter). The list endpoint has no search parameter, so the
 * search box filters the fetched payments client-side by payment number
 * and supplier name.
 *
 * Copy: the `vendor-payment` namespace in contracts has no `ui` section
 * (only errors/labels/msgs), so list copy comes from the vendor-bill
 * namespace's payments keys (`ui.payments.*`, `ui.payDialog.open`,
 * `ui.tabs.all`) — real keys, no invention. Status/method labels come
 * from `vendor-payment:labels.*`.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { useVendorPayments } from '../vendor-payment-api';
import type { VendorPaymentStatus } from '../types';
import {
  VendorPaymentListView,
  type VendorPaymentListCopy,
  type VendorPaymentListRow,
} from './vendor-payment-list-view';

export interface VendorPaymentListProps {
  orgId: string;
  /** Payment tap. The route decides the destination. */
  onOpenPayment?: (paymentId: string) => void;
  /** Record tap. The route decides the destination. */
  onCreate?: () => void;
  /** Initial supplier filter; unset means all. */
  initialPartyId?: string;
}

const STATUSES: readonly VendorPaymentStatus[] = ['DRAFT', 'POSTED', 'REVERSED'];

export function VendorPaymentList({
  orgId,
  onOpenPayment,
  onCreate,
  initialPartyId,
}: VendorPaymentListProps) {
  const { t } = useTranslation('vendor-payment');
  const { t: tv } = useTranslation('vendor-bill');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();
  const [selectedStatus, setSelectedStatus] = useState<VendorPaymentStatus | null>(null);
  const [search, setSearch] = useState('');

  const query = useVendorPayments(orgId, {
    status: selectedStatus ?? undefined,
    partyId: initialPartyId,
  });

  const copy: VendorPaymentListCopy = {
    title: tv('ui.payments.title'),
    subtitle: tv('ui.payments.description'),
    searchPlaceholder: tc('placeholders.search'),
    allLabel: tv('ui.tabs.all'),
    emptyTitle: tv('ui.payments.none'),
    emptyDescription: tv('ui.payments.description'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    createLabel: tv('ui.payDialog.open'),
  };

  const rows = useMemo<VendorPaymentListRow[]>(() => {
    const payments = query.data?.items ?? [];
    const needle = search.trim().toLowerCase();
    return payments
      .filter((payment) => {
        if (!needle) return true;
        return [payment.number, payment.partyName ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle);
      })
      .map((payment) => ({
        id: payment.id,
        number: payment.number,
        supplierName: payment.partyName ?? tv('ui.supplier'),
        paymentDate: payment.paymentDate,
        methodLabel: t(`labels.method.${payment.method}`),
        amount: formatMinorAmount(payment.amount, payment.currency, locale),
        status: payment.status,
        statusLabel: t(`labels.status.${payment.status}`),
      }));
  }, [query.data, search, locale, t, tv]);

  return (
    <VendorPaymentListView
      copy={copy}
      rows={rows}
      statusOptions={[
        { value: '', label: copy.allLabel },
        ...STATUSES.map((status) => ({
          value: status,
          label: t(`labels.status.${status}`),
        })),
      ]}
      selectedStatus={selectedStatus}
      onSelectStatus={setSelectedStatus}
      search={search}
      onSearchChange={setSearch}
      loading={query.isLoading}
      error={query.isError}
      onRetry={() => void query.refetch()}
      onOpenPayment={(paymentId) => onOpenPayment?.(paymentId)}
      onCreate={onCreate}
    />
  );
}
