/**
 * Warehouse API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors apps/web/src/features/warehouse-module/warehouse-api.ts (which
 * uses the Orval-generated client; mobile's `apiClient.get` returns the
 * raw JSON body, so the normalisers below validate the
 * `{ success: true, data }` envelope the server actually sends).
 *
 * Endpoints (verified against the server routes on this branch):
 * - GET /organizations/{orgId}/warehouses
 *   (`apps/server/src/api/modules/warehouse/hono-routes/list-warehouses.route.ts`,
 *   operationId `listWarehouses`, permission `read:warehouse`)
 * - GET /organizations/{orgId}/warehouses/{warehouseId}
 *   (`get-warehouse.route.ts`, operationId `getWarehouse`)
 * - GET /organizations/{orgId}/locations?warehouseId=
 *   (`apps/server/src/api/modules/warehouse-location/hono-routes/list-locations.route.ts`,
 *   operationId `listWarehouseLocations`, permission `read:warehouse-location`)
 * - GET /organizations/{orgId}/stock-balances?warehouseId=
 *   (stock-movement module, operationId `listStockBalances`)
 *
 * Read-only in this phase: no create/update/deactivate mutations are
 * built here (see TODO.md).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  WarehouseDtoSchema,
  WarehouseOffsetListResponseSchema,
  type WarehouseDto,
  type WarehouseListItemDto,
} from '@avuny/contracts/warehouse';
import {
  WarehouseLocationOffsetListResponseSchema,
  type WarehouseLocationListItemDto,
} from '@avuny/contracts/warehouse-location';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';
import type { WarehouseStatus, WarehouseTypeFilter } from './types';

/* ------------------------- envelope normalisers ------------------------- */

const WarehouseListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: WarehouseOffsetListResponseSchema,
});

const WarehouseEnvelopeSchema = z.object({
  success: z.literal(true),
  data: WarehouseDtoSchema,
});

const WarehouseLocationListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: WarehouseLocationOffsetListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering wrong rows. */
export const normalizeWarehouseList = (data: unknown) =>
  WarehouseListEnvelopeSchema.parse(data).data;

export const normalizeWarehouse = (data: unknown): WarehouseDto =>
  WarehouseEnvelopeSchema.parse(data).data;

export const normalizeWarehouseLocationList = (data: unknown) =>
  WarehouseLocationListEnvelopeSchema.parse(data).data;

export function statusToIsActive(
  status: WarehouseStatus,
): 'true' | 'false' | undefined {
  return status === 'all' ? undefined : status === 'active' ? 'true' : 'false';
}

/* --------------------------------- queries --------------------------------- */

export type WarehouseListParams = {
  /** 1-based. */
  page: number;
  pageSize: number;
  status: WarehouseStatus;
  type: WarehouseTypeFilter;
  search: string;
};

export const getWarehousesQueryKey = (orgId: string, params: WarehouseListParams) =>
  ['warehouses', orgId, params] as const;

export const getWarehouseQueryKey = (orgId: string, warehouseId: string) =>
  ['warehouses', orgId, warehouseId] as const;

export const getWarehouseLocationsQueryKey = (
  orgId: string,
  warehouseId: string,
  page: number,
) => ['warehouses', orgId, warehouseId, 'locations', page] as const;

export function buildWarehouseListQuery(params: WarehouseListParams): string {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  const isActive = statusToIsActive(params.status);
  if (isActive) query.set('isActive', isActive);
  if (params.type !== 'all') query.set('type', params.type);
  if (params.search) query.set('search', params.search);
  return query.toString();
}

const NO_WAREHOUSES: WarehouseListItemDto[] = [];
const NO_LOCATIONS: WarehouseLocationListItemDto[] = [];

export function useWarehouseList(orgId: string, params: WarehouseListParams) {
  const query = useQuery({
    queryKey: getWarehousesQueryKey(orgId, params),
    queryFn: async () =>
      normalizeWarehouseList(
        await apiClient.get(
          `/organizations/${orgId}/warehouses?${buildWarehouseListQuery(params)}`,
        ),
      ),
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
    warehouses: query.data?.items ?? NO_WAREHOUSES,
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

export function useWarehouse(orgId: string, warehouseId: string) {
  const query = useQuery({
    queryKey: getWarehouseQueryKey(orgId, warehouseId),
    queryFn: async () =>
      normalizeWarehouse(
        await apiClient.get(`/organizations/${orgId}/warehouses/${warehouseId}`),
      ),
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
    warehouse: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

/** Locations of one warehouse, paged. */
export function useWarehouseLocations(
  orgId: string,
  warehouseId: string,
  page = 1,
  pageSize = 20,
) {
  const query = useQuery({
    queryKey: getWarehouseLocationsQueryKey(orgId, warehouseId, page),
    queryFn: async () =>
      normalizeWarehouseLocationList(
        await apiClient.get(
          `/organizations/${orgId}/locations?warehouseId=${warehouseId}&page=${page}&pageSize=${pageSize}`,
        ),
      ),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  return {
    locations: query.data?.items ?? NO_LOCATIONS,
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
