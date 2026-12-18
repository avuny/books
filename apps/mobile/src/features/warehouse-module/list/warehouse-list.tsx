import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WarehouseListItemDto,
  WarehouseStatus,
  WarehouseTypeFilter,
} from '../types';
import { useWarehouseList } from '../warehouse-api';
import { WarehouseListView, type WarehouseListViewCopy } from './warehouse-list-view';

const PAGE_SIZE = 20;
const STATUS_OPTIONS: WarehouseStatus[] = ['all', 'active', 'inactive'];
const TYPE_OPTIONS: WarehouseTypeFilter[] = ['all', 'physical', 'virtual'];

export type WarehouseListProps = {
  orgId: string;
  onViewWarehouse: (warehouseId: string) => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Search is debounced 400 ms; pagination accumulates pages.
 */
export function WarehouseList({ orgId, onViewWarehouse }: WarehouseListProps) {
  const { t } = useTranslation(['warehouse', 'common']);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<WarehouseStatus>('all');
  const [type, setType] = useState<WarehouseTypeFilter>('all');
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<WarehouseListItemDto[]>([]);

  useEffect(() => {
    const handle = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const params = useMemo(
    () => ({ page, pageSize: PAGE_SIZE, status, type, search }),
    [page, status, type, search],
  );
  const { warehouses, total, isLoading, isFetching, isError, refetch } =
    useWarehouseList(orgId, params);

  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [status, type, search]);
  useEffect(() => {
    if (page === 1) {
      setAccumulated(warehouses);
    } else {
      setAccumulated((current) => {
        const seen = new Set(current.map((w) => w.id));
        return [...current, ...warehouses.filter((w) => !seen.has(w.id))];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouses, page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const copy: WarehouseListViewCopy = {
    title: t('warehouse:list.title'),
    description: t('warehouse:list.description'),
    searchPlaceholder: t('warehouse:list.search.placeholder'),
    emptyTitle: t('warehouse:empty.title'),
    emptyDescription: t('warehouse:empty.description'),
    errorMessage: t('common:errors.generic'),
    retryLabel: t('common:actions.retry'),
    loadMoreLabel: t('warehouse:pagination.next'),
    summary: t('warehouse:pagination.summary')
      .replace('{from}', String(total === 0 ? 0 : 1))
      .replace('{to}', String(accumulated.length))
      .replace('{total}', String(total)),
    getTypeLabel: (warehouseType) => t(`warehouse:labels.types.${warehouseType}`),
    getStatusLabel: (warehouse) => {
      const parts: string[] = [];
      if (warehouse.isDefault) parts.push(t('warehouse:badges.default'));
      if (warehouse.isSystem) parts.push(t('warehouse:badges.system'));
      parts.push(
        t(`warehouse:labels.states.${warehouse.isActive ? 'active' : 'inactive'}`),
      );
      return parts.join(' · ');
    },
  };

  const statusOptions = STATUS_OPTIONS.map((value) => ({
    value,
    label: t(`warehouse:list.tabs.${value}`),
  }));
  const typeOptions = TYPE_OPTIONS.map((value) => ({
    value,
    label:
      value === 'all'
        ? t('warehouse:filter.allWarehouses')
        : t(`warehouse:filter.${value}`),
  }));

  return (
    <WarehouseListView
      copy={copy}
      warehouses={accumulated}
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
      type={type}
      typeOptions={typeOptions}
      onTypeChange={(next) => {
        const found = TYPE_OPTIONS.find((s) => s === next);
        if (found) setType(found);
      }}
      onRefresh={() => refetch()}
      onLoadMore={() => setPage((p) => Math.min(pageCount, p + 1))}
      onViewWarehouse={onViewWarehouse}
    />
  );
}
