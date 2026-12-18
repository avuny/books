import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  InventoryTransferListItemDto,
  InventoryTransferStatusFilter,
} from '../types';
import { useTransferList } from '../inventory-transfer-api';
import {
  InventoryTransferListView,
  type InventoryTransferListViewCopy,
} from './inventory-transfer-list-view';

const PAGE_SIZE = 20;
const STATUS_OPTIONS: InventoryTransferStatusFilter[] = [
  'all',
  'DRAFT',
  'IN_TRANSIT',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
];

export type InventoryTransferListProps = {
  orgId: string;
  onViewTransfer: (transferId: string) => void;
  onCreateTransfer?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Search is debounced 400 ms; pagination accumulates pages.
 * The `inventory-transfer` locale has no `list` / `pagination` sections,
 * so those strings use `t(key, 'English fallback')` (see TODO.md).
 */
export function InventoryTransferList({
  orgId,
  onViewTransfer,
  onCreateTransfer,
}: InventoryTransferListProps) {
  const { t } = useTranslation(['inventory-transfer', 'common']);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<InventoryTransferStatusFilter>('all');
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<InventoryTransferListItemDto[]>([]);

  useEffect(() => {
    const handle = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const params = useMemo(
    () => ({ page, pageSize: PAGE_SIZE, status, search }),
    [page, status, search],
  );
  const { transfers, total, isLoading, isFetching, isError, refetch } =
    useTransferList(orgId, params);

  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [status, search]);
  useEffect(() => {
    if (page === 1) {
      setAccumulated(transfers);
    } else {
      setAccumulated((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...transfers.filter((item) => !seen.has(item.id))];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transfers, page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const copy: InventoryTransferListViewCopy = {
    title: t('inventory-transfer:ui.title'),
    description: t('inventory-transfer:ui.description'),
    searchPlaceholder: t('inventory-transfer:ui.search'),
    emptyTitle: t('inventory-transfer:ui.empty'),
    emptyDescription: t('inventory-transfer:ui.emptyHint'),
    errorMessage: t('common:errors.generic'),
    retryLabel: t('common:actions.retry'),
    loadMoreLabel: t('inventory-transfer:ui.next'),
    summary: t('inventory-transfer:ui.summary')
      .replace('{from}', String(total === 0 ? 0 : 1))
      .replace('{to}', String(accumulated.length))
      .replace('{total}', String(total)),
    createLabel: t('inventory-transfer:ui.new'),
    getStatusLabel: (transferStatus: string) =>
      t(`inventory-transfer:labels.status.${transferStatus}`, {
        defaultValue: transferStatus,
      }),
  };

  const statusOptions = STATUS_OPTIONS.map((value) => ({
    value,
    label:
      value === 'all'
        ? t('inventory-transfer:ui.all')
        : t(`inventory-transfer:labels.status.${value}`, { defaultValue: value }),
  }));

  return (
    <InventoryTransferListView
      copy={copy}
      transfers={accumulated}
      total={total}
      page={page}
      pageCount={pageCount}
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      search={searchInput}
      onSearchChange={setSearchInput}
      status={status}
      statusOptions={statusOptions}
      onStatusChange={(next) => {
        const found = STATUS_OPTIONS.find((s) => s === next);
        if (found) setStatus(found);
      }}
      onRefresh={() => refetch()}
      onLoadMore={() => setPage((p) => Math.min(pageCount, p + 1))}
      onCreatePress={onCreateTransfer}
      onViewTransfer={onViewTransfer}
    />
  );
}
