import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ItemListItemDto, ItemStatus } from '../types';
import { useItemCategories, useItemList } from '../item-api';
import { ItemListView, type ItemListViewCopy } from './item-list-view';

const PAGE_SIZE = 20;
const STATUS_OPTIONS: ItemStatus[] = ['all', 'active', 'inactive'];

export type ItemListProps = {
  /** Header trailing slot (the tabs route passes the More action). */
  headerAction?: ReactNode;
  orgId: string;
  onViewItem: (itemId: string) => void;
  onCreateItem?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Search is debounced 400 ms before it reaches the server query.
 * Pagination accumulates pages ("Load more"); any filter/search change
 * restarts from page 1.
 */
export function ItemList({
  orgId,
  onViewItem,
  onCreateItem,
  headerAction,
}: ItemListProps) {
  const { t, i18n } = useTranslation(['item', 'common']);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ItemStatus>('all');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<ItemListItemDto[]>([]);

  useEffect(() => {
    const handle = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const params = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      status,
      search,
      categoryId: categoryId ?? undefined,
    }),
    [page, status, search, categoryId],
  );
  const { items, total, isLoading, isFetching, isError, refetch } = useItemList(
    orgId,
    params,
  );
  const { categories } = useItemCategories(orgId);

  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [status, search, categoryId]);
  useEffect(() => {
    if (page === 1) {
      setAccumulated(items);
    } else {
      setAccumulated((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...items.filter((item) => !seen.has(item.id))];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const copy: ItemListViewCopy = {
    title: t('item:list.title'),
    description: t('item:list.description'),
    searchPlaceholder: t('item:list.search.placeholder'),
    emptyTitle: t('item:empty.title'),
    emptyDescription: t('item:empty.description'),
    errorMessage: t('common:errors.generic'),
    retryLabel: t('common:actions.retry'),
    loadMoreLabel: t('item:pagination.next'),
    summary: t('item:pagination.summary')
      .replace('{from}', String(total === 0 ? 0 : 1))
      .replace('{to}', String(accumulated.length))
      .replace('{total}', String(total)),
    createLabel: t('item:actions.create'),
    getStatusLabel: (isActive: boolean) =>
      t(`item:type.${isActive ? 'active' : 'inactive'}`),
    getTrackedLabel: (item) => {
      if (!item.isInventoryTracked) return t('item:type.untracked');
      const parts = [t('item:type.tracked')];
      if (item.isBatchTracked) parts.push(t('item:type.batch'));
      if (item.isExpiryTracked) parts.push(t('item:type.expiry'));
      return parts.join(' · ');
    },
    statusTabsAria: t('item:list.tabs.aria'),
  };

  const statusOptions = STATUS_OPTIONS.map((value) => ({
    value,
    label: t(`item:list.tabs.${value}`),
  }));
  const categoryOptions = [
    { value: 'all', label: t('item:list.tabs.all') },
    ...categories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

  return (
    <ItemListView
      headerAction={headerAction}
      copy={copy}
      items={accumulated}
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
      categoryId={categoryId}
      categoryOptions={categoryOptions}
      onCategoryChange={(next) => setCategoryId(next === 'all' ? null : next)}
      onRefresh={() => refetch()}
      onLoadMore={() => setPage((p) => Math.min(pageCount, p + 1))}
      onCreatePress={onCreateItem}
      onViewItem={onViewItem}
    />
  );
}
