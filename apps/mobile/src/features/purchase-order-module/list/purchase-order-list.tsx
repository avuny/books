/**
 * Purchase order list container. Only the container calls
 * `useTranslation`, API hooks or navigation callbacks; it builds
 * already-translated `copy` and already-formatted rows and passes them to
 * the pure `PurchaseOrderListView`. The feature never navigates: taps call
 * `onOpenOrder` / `onCreate` and the route decides.
 *
 * Data: GET /purchaseOrder/organizations/{orgId}/purchase-orders — the
 * server list supports `search`, `status` and pagination, so filtering
 * and paging are server-side.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../i18n/use-locale';
import { formatMinorAmount } from '../lib/format-money';
import { usePurchaseOrders } from '../purchase-order-api';
import type { PurchaseOrderStatus } from '../types';
import {
  PurchaseOrderListView,
  type PurchaseOrderListCopy,
  type PurchaseOrderListRow,
} from './purchase-order-list-view';

export interface PurchaseOrderListProps {
  orgId: string;
  /** Order tap. The route decides the destination. */
  onOpenOrder?: (orderId: string) => void;
  /** Create tap. The route decides the destination. */
  onCreate?: () => void;
  /** Initial supplier filter; unset means all. */
  initialPartyId?: string;
}

const STATUSES: readonly PurchaseOrderStatus[] = [
  'DRAFT',
  'CONFIRMED',
  'PARTIALLY_SHIPPED',
  'IN_TRANSIT',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CLOSED',
  'CANCELLED',
];

const PAGE_SIZE = 20;

export function PurchaseOrderList({
  orgId,
  onOpenOrder,
  onCreate,
  initialPartyId,
}: PurchaseOrderListProps) {
  const { t } = useTranslation('purchase-order');
  const { t: tc } = useTranslation('common');
  const { locale } = useLocale();
  const [selectedStatus, setSelectedStatus] = useState<PurchaseOrderStatus | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const query = usePurchaseOrders(orgId, {
    search: search || undefined,
    status: selectedStatus ?? undefined,
    partyId: initialPartyId,
    page,
  });

  const copy: PurchaseOrderListCopy = {
    title: t('list.title'),
    subtitle: t('list.description'),
    searchPlaceholder: t('list.searchPlaceholder'),
    allLabel: t('scopes.all'),
    emptyTitle: t('empty.title'),
    emptyDescription: t('empty.description'),
    errorMessage: tc('alertMsgs.unknownError'),
    retryLabel: tc('combobox.retry', 'Retry'),
    createLabel: t('list.newButton'),
    pageLabel: t('pagination.pageOf'),
    previousLabel: t('pagination.previous'),
    nextLabel: t('pagination.next'),
  };

  const rows = useMemo<PurchaseOrderListRow[]>(
    () =>
      (query.data?.items ?? []).map((order) => ({
        id: order.id,
        number: order.number,
        supplierName: order.partyName ?? t('details.supplier'),
        orderDate: order.orderDate,
        total: formatMinorAmount(order.totalAmount, order.currency, locale),
        status: order.status,
        statusLabel: t(`labels.status.${order.status}`),
      })),
    [query.data, locale, t],
  );

  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <PurchaseOrderListView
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
      onSelectStatus={(status) => {
        setSelectedStatus(status);
        setPage(1);
      }}
      search={search}
      onSearchChange={(text) => {
        setSearch(text);
        setPage(1);
      }}
      loading={query.isLoading}
      error={query.isError}
      onRetry={() => void query.refetch()}
      onOpenOrder={(orderId) => onOpenOrder?.(orderId)}
      onCreate={onCreate}
      page={page}
      pageCount={pageCount}
      onPreviousPage={() => setPage((p) => Math.max(1, p - 1))}
      onNextPage={() => setPage((p) => Math.min(pageCount, p + 1))}
    />
  );
}
