import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  InventoryAdjustmentListItemDto,
  InventoryAdjustmentStatusFilter,
} from '../types';
import { useAdjustmentList } from '../inventory-adjustment-api';
import {
  InventoryAdjustmentListView,
  type InventoryAdjustmentListViewCopy,
} from './inventory-adjustment-list-view';

const PAGE_SIZE = 20;
const STATUS_OPTIONS: InventoryAdjustmentStatusFilter[] = [
  'all',
  'DRAFT',
  'CONFIRMED',
  'CANCELLED',
];

export type InventoryAdjustmentListProps = {
  orgId: string;
  onViewAdjustment: (adjustmentId: string) => void;
  onCreateAdjustment?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Search is debounced 400 ms; pagination accumulates pages.
 */
export function InventoryAdjustmentList({
  orgId,
  onViewAdjustment,
  onCreateAdjustment,
}: InventoryAdjustmentListProps) {
  const { t } = useTranslation(['inventory-adjustment', 'common']);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<InventoryAdjustmentStatusFilter>('all');
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<InventoryAdjustmentListItemDto[]>([]);

  useEffect(() => {
    const handle = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const params = useMemo(
    () => ({ page, pageSize: PAGE_SIZE, status, search }),
    [page, status, search],
  );
  const { adjustments, total, isLoading, isFetching, isError, refetch } =
    useAdjustmentList(orgId, params);

  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [status, search]);
  useEffect(() => {
    if (page === 1) {
      setAccumulated(adjustments);
    } else {
      setAccumulated((current) => {
        const seen = new Set(current.map((a) => a.id));
        return [...current, ...adjustments.filter((a) => !seen.has(a.id))];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adjustments, page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const copy: InventoryAdjustmentListViewCopy = {
    title: t('inventory-adjustment:list.title'),
    description: t('inventory-adjustment:list.description'),
    searchPlaceholder: t('inventory-adjustment:list.search'),
    emptyTitle: t('inventory-adjustment:empty.title'),
    emptyDescription: t('inventory-adjustment:empty.description'),
    errorMessage: t('common:errors.generic'),
    retryLabel: t('common:actions.retry'),
    loadMoreLabel: t('inventory-adjustment:pagination.next'),
    summary: t('inventory-adjustment:pagination.showing')
      .replace('{from}', String(total === 0 ? 0 : 1))
      .replace('{to}', String(accumulated.length))
      .replace('{total}', String(total)),
    createLabel: t('inventory-adjustment:list.newButton'),
    getStatusLabel: (adjustmentStatus: string) =>
      t(`inventory-adjustment:labels.status.${adjustmentStatus}`, {
        defaultValue: adjustmentStatus,
      }),
  };

  const statusOptions = STATUS_OPTIONS.map((value) => ({
    value,
    label:
      value === 'all'
        ? t('inventory-adjustment:list.all')
        : t(`inventory-adjustment:labels.status.${value}`, { defaultValue: value }),
  }));

  return (
    <InventoryAdjustmentListView
      copy={copy}
      adjustments={accumulated}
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
      onCreatePress={onCreateAdjustment}
      onViewAdjustment={onViewAdjustment}
    />
  );
}
