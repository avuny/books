/**
 * Vendor bill list container. Only the container calls `useTranslation`,
 * API hooks or navigation callbacks; it builds already-translated `copy`
 * and already-formatted rows and passes them to the pure
 * `VendorBillListView`. The feature never navigates: taps call
 * `onOpenBill` / `onCreate` and the route decides.
 *
 * Data: GET /vendorBill/organizations/{orgId}/vendor-bills?status=
 * (server filter). The list endpoint has no search parameter, so the
 * search box filters the fetched bills client-side by bill number,
 * supplier name and supplier invoice number.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../../purchase-order-module/lib/format-money';
import { useVendorBills } from '../vendor-bill-api';
import type { VendorBillStatus } from '../types';
import {
  VendorBillListView,
  type VendorBillListCopy,
  type VendorBillListRow,
} from './vendor-bill-list-view';

export interface VendorBillListProps {
  /** Header trailing slot (the tabs route passes the More action). */
  headerAction?: ReactNode;
  orgId: string;
  /** Bill tap. The route decides the destination. */
  onOpenBill?: (billId: string) => void;
  /** Create tap. The route decides the destination. */
  onCreate?: () => void;
  /** Initial status filter; unset means all. */
  initialPartyId?: string;
}

const STATUSES: readonly VendorBillStatus[] = ['DRAFT', 'POSTED', 'REVERSED'];

export function VendorBillList({
  headerAction,
  orgId,
  onOpenBill,
  onCreate,
  initialPartyId,
}: VendorBillListProps) {
  const { t } = useTranslation('vendor-bill');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();
  const [selectedStatus, setSelectedStatus] = useState<VendorBillStatus | null>(null);
  const [search, setSearch] = useState('');

  const query = useVendorBills(orgId, {
    status: selectedStatus ?? undefined,
    partyId: initialPartyId,
  });

  const copy: VendorBillListCopy = {
    title: t('ui.title'),
    subtitle: t('ui.description'),
    searchPlaceholder: tc('placeholders.search'),
    allLabel: t('ui.tabs.all'),
    emptyTitle: t('ui.none'),
    emptyDescription: t('ui.description'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    createLabel: t('ui.newFromReceipt'),
    loadingLabel: tc('placeholders.loading'),
  };

  const rows = useMemo<VendorBillListRow[]>(() => {
    const bills = query.data?.items ?? [];
    const needle = search.trim().toLowerCase();
    return bills
      .filter((bill) => {
        if (!needle) return true;
        return [bill.number, bill.partyName ?? '', bill.supplierInvoiceNumber ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle);
      })
      .map((bill) => ({
        id: bill.id,
        number: bill.number,
        supplierName: bill.partyName ?? t('ui.supplier'),
        invoiceDate: bill.invoiceDate,
        total: formatMinorAmount(bill.total, bill.currency, locale),
        outstanding: formatMinorAmount(
          bill.outstandingAmount,
          bill.currency,
          locale,
        ),
        status: bill.status,
        statusLabel: t(`labels.status.${bill.status}`),
      }));
  }, [query.data, search, locale, t]);

  return (
    <VendorBillListView
      headerAction={headerAction}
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
      onOpenBill={(billId) => onOpenBill?.(billId)}
      onCreate={onCreate}
    />
  );
}
