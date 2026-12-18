import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STOCK_MOVEMENT_TYPES } from '@avuny/contracts/stock-movement';
import type { StockMovementLineHistoryItem } from '@avuny/contracts/stock-movement';
import { useStockMovements } from '../stock-movement-api';
import {
  StockMovementListView,
  type StockMovementListViewCopy,
} from './stock-movement-list-view';

const PAGE_SIZE = 20;

export type StockMovementListProps = {
  orgId: string;
  /** Scope the history to one item (item details "Movements" tab). */
  itemId?: string;
  /** Scope the history to one warehouse (warehouse details). */
  warehouseId?: string;
  /** Scope the history to one location. */
  locationId?: string;
  onViewMovement?: (movement: StockMovementLineHistoryItem) => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. The history endpoint has no free-text search param (the contracts
 * query schema carries itemId / locationId / warehouseId / type / from /
 * to only), so there is no search box — filtering is by movement type
 * plus the optional scope props above, exactly like the web list.
 */
export function StockMovementList({
  orgId,
  itemId,
  warehouseId,
  locationId,
  onViewMovement,
}: StockMovementListProps) {
  const { t, i18n } = useTranslation(['stock-movement', 'common']);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<StockMovementLineHistoryItem[]>([]);

  const params = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      itemId,
      warehouseId,
      locationId,
      type: typeFilter ?? undefined,
    }),
    [page, itemId, warehouseId, locationId, typeFilter],
  );
  const { movements, total, isLoading, isFetching, isError, refetch } =
    useStockMovements(orgId, params);

  // "Load more" appends pages; any filter/scope change restarts from page 1.
  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [typeFilter, itemId, warehouseId, locationId]);
  useEffect(() => {
    if (page === 1) {
      setAccumulated(movements);
    } else {
      setAccumulated((current) => {
        const seen = new Set(current.map((m) => m.lineId));
        return [...current, ...movements.filter((m) => !seen.has(m.lineId))];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movements, page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const formatPostedAt = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));

  const copy: StockMovementListViewCopy = {
    title: t('stock-movement:table.title', 'Stock movements'),
    emptyTitle: t('stock-movement:table.empty', 'No stock movements recorded.'),
    emptyDescription: t(
      'stock-movement:table.emptyFiltered',
      'No stock movements match the selected filters.',
    ),
    errorMessage: t('common:errors.generic'),
    retryLabel: t('common:actions.retry'),
    loadMoreLabel: t('stock-movement:pagination.next', 'Next'),
    summary: t('stock-movement:pagination.summary')
      .replace('{from}', String(total === 0 ? 0 : 1))
      .replace('{to}', String(accumulated.length))
      .replace('{total}', String(total)),
    getTypeLabel: (type: string) =>
      t(`stock-movement:types.${type}`, { defaultValue: type }),
    getDirectionLabel: (direction: 'IN' | 'OUT') =>
      t(`stock-movement:direction.${direction === 'IN' ? 'in' : 'out'}`, direction),
    reversalLabel: t('stock-movement:table.reversal'),
    formatPostedAt,
  };

  const typeOptions = [
    { value: 'all', label: t('stock-movement:filter.allTypes', 'All types') },
    ...STOCK_MOVEMENT_TYPES.map((type) => ({
      value: type,
      label: t(`stock-movement:types.${type}`, { defaultValue: type }),
    })),
  ];

  return (
    <StockMovementListView
      copy={copy}
      movements={accumulated}
      total={total}
      page={page}
      pageCount={pageCount}
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      typeFilter={typeFilter ?? 'all'}
      typeOptions={typeOptions}
      onTypeFilterChange={(next) =>
        setTypeFilter(next === 'all' ? null : next)
      }
      onRefresh={() => refetch()}
      onLoadMore={() => setPage((p) => Math.min(pageCount, p + 1))}
      onViewMovement={onViewMovement}
    />
  );
}
