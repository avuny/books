/**
 * Stock movement API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors apps/web/src/features/stock-movement-module/stock-movement-api.ts
 * (which uses the Orval-generated client; mobile's `apiClient.get` returns
 * the raw JSON body, so the normalisers below validate the
 * `{ success: true, data }` envelope the server actually sends).
 *
 * Endpoints (verified against the server routes on this branch):
 * - GET /organizations/{orgId}/stock-movements
 *   (`apps/server/src/api/modules/stock-movement/hono-routes/list-stock-movements.route.ts`,
 *   operationId `listStockMovements`, permission `read:stock-movement`)
 * - GET /organizations/{orgId}/stock-balances
 *   (`list-stock-balances.route.ts`, operationId `listStockBalances`)
 * - GET /organizations/{orgId}/items/{itemId}/stock
 *   (`get-item-stock.route.ts`, operationId `getItemStock`)
 *
 * Read-only: stock is posted only by server-side document flows (adjustment
 * confirm, transfer dispatch/receive, sales, purchases). Nothing here posts
 * a movement from the phone.
 *
 * Running balance: the server computes `runningBalance` per
 * (item, physical location), chronologically
 * (`stock-movement.repository.ts` window function). The client takes it
 * verbatim and never recomputes it from a paged list — outer filters and
 * pagination would corrupt a client-side running total.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ItemStockDtoSchema,
  StockBalanceListResponseSchema,
  StockMovementLineHistoryResponseSchema,
  type ItemStockDto,
  type StockBalanceListResponse,
  type StockMovementLineHistoryItem,
  type StockMovementLineHistoryResponse,
} from '@avuny/contracts/stock-movement';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const StockMovementHistoryEnvelopeSchema = z.object({
  success: z.literal(true),
  data: StockMovementLineHistoryResponseSchema,
});

const StockBalanceListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: StockBalanceListResponseSchema,
});

const ItemStockEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ItemStockDtoSchema,
});

/** Reject a malformed history envelope rather than rendering wrong rows. */
export const normalizeStockMovementHistory = (
  data: unknown,
): StockMovementLineHistoryResponse =>
  StockMovementHistoryEnvelopeSchema.parse(data).data;

/** Reject a malformed balances envelope rather than rendering wrong stock. */
export const normalizeStockBalanceList = (
  data: unknown,
): StockBalanceListResponse => StockBalanceListEnvelopeSchema.parse(data).data;

/** Reject a malformed item-stock envelope rather than rendering wrong stock. */
export const normalizeItemStock = (data: unknown): ItemStockDto =>
  ItemStockEnvelopeSchema.parse(data).data;

/**
 * Normalise one history row: every nullable display field becomes `null`
 * instead of `undefined` (mirrors the web `normalizeStockMovement`), and
 * `direction` falls back to the physical side of the movement when the
 * server did not send it (a movement INTO a physical warehouse is IN,
 * OUT of one is OUT).
 */
export function normalizeStockMovement(
  raw: StockMovementLineHistoryItem,
): StockMovementLineHistoryItem {
  return {
    ...raw,
    sourceType: raw.sourceType ?? null,
    sourceId: raw.sourceId ?? null,
    sourceRef: raw.sourceRef ?? null,
    itemName: raw.itemName ?? null,
    baseUnitSymbol: raw.baseUnitSymbol ?? null,
    batchId: raw.batchId ?? null,
    fromLocationCode: raw.fromLocationCode ?? null,
    fromLocationName: raw.fromLocationName ?? null,
    fromWarehouseId: raw.fromWarehouseId ?? null,
    fromWarehouseName: raw.fromWarehouseName ?? null,
    fromWarehouseType: raw.fromWarehouseType ?? null,
    toLocationCode: raw.toLocationCode ?? null,
    toLocationName: raw.toLocationName ?? null,
    toWarehouseId: raw.toWarehouseId ?? null,
    toWarehouseName: raw.toWarehouseName ?? null,
    toWarehouseType: raw.toWarehouseType ?? null,
    physicalWarehouseId: raw.physicalWarehouseId ?? null,
    physicalWarehouseName: raw.physicalWarehouseName ?? null,
    physicalLocationId: raw.physicalLocationId ?? null,
    physicalLocationCode: raw.physicalLocationCode ?? null,
    physicalLocationName: raw.physicalLocationName ?? null,
    direction:
      raw.direction ?? (raw.toWarehouseType === 'physical' ? 'IN' : 'OUT'),
  };
}

/* --------------------------------- queries --------------------------------- */

export type StockMovementListParams = {
  /** 1-based. */
  page: number;
  pageSize: number;
  itemId?: string;
  locationId?: string;
  warehouseId?: string;
  /** Movement type, e.g. `adjustment`, `transfer`, `sale`. Omit for all. */
  type?: string;
  from?: string;
  to?: string;
};

export const getStockMovementsQueryKey = (
  orgId: string,
  params: StockMovementListParams,
) => ['stock-movements', orgId, params] as const;

export const getStockBalancesQueryKey = (
  orgId: string,
  params: { page: number; pageSize: number; itemId?: string; warehouseId?: string; locationId?: string },
) => ['stock-balances', orgId, params] as const;

export const getItemStockQueryKey = (orgId: string, itemId: string) =>
  ['items', orgId, itemId, 'stock'] as const;

/** Query strings carry only set params; empty strings never reach the server. */
export function buildStockMovementQuery(params: StockMovementListParams): string {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.itemId) query.set('itemId', params.itemId);
  if (params.locationId) query.set('locationId', params.locationId);
  if (params.warehouseId) query.set('warehouseId', params.warehouseId);
  if (params.type) query.set('type', params.type);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  return query.toString();
}

const NO_MOVEMENTS: StockMovementLineHistoryItem[] = [];

export function useStockMovements(
  orgId: string,
  params: StockMovementListParams,
  options?: { enabled?: boolean },
) {
  const query = useQuery({
    queryKey: getStockMovementsQueryKey(orgId, params),
    queryFn: async () => {
      const response = normalizeStockMovementHistory(
        await apiClient.get(
          `/organizations/${orgId}/stock-movements?${buildStockMovementQuery(params)}`,
        ),
      );
      return {
        ...response,
        items: response.items.map(normalizeStockMovement),
      };
    },
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: (failureCount, error) => {
      if (
        error instanceof ApiError &&
        (error.status === 403 || error.status === 404 || error.status === 422)
      ) {
        return false;
      }
      return failureCount < 2;
    },
  });

  return {
    movements: query.data?.items ?? NO_MOVEMENTS,
    total: query.data?.total ?? 0,
    page: query.data?.page ?? params.page,
    pageSize: query.data?.pageSize ?? params.pageSize,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useStockBalances(
  orgId: string,
  params: { page: number; pageSize: number; itemId?: string; warehouseId?: string; locationId?: string },
  options?: { enabled?: boolean },
) {
  const query = useQuery({
    queryKey: getStockBalancesQueryKey(orgId, params),
    queryFn: async () => {
      const queryString = new URLSearchParams({
        page: String(params.page),
        pageSize: String(params.pageSize),
      });
      if (params.itemId) queryString.set('itemId', params.itemId);
      if (params.warehouseId) queryString.set('warehouseId', params.warehouseId);
      if (params.locationId) queryString.set('locationId', params.locationId);
      return normalizeStockBalanceList(
        await apiClient.get(
          `/organizations/${orgId}/stock-balances?${queryString.toString()}`,
        ),
      );
    },
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  return {
    balances: query.data?.items ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

/** On-hand stock of one item, split per warehouse (physical + in transit). */
export function useItemStock(
  orgId: string,
  itemId: string,
  options?: { enabled?: boolean },
) {
  const query = useQuery({
    queryKey: getItemStockQueryKey(orgId, itemId),
    queryFn: async () =>
      normalizeItemStock(
        await apiClient.get(`/organizations/${orgId}/items/${itemId}/stock`),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });

  return {
    stock: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
