/**
 * Item API layer — the only file in this feature that knows the hand-written
 * API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors apps/web/src/features/item-module/item-api.ts (which uses the
 * Orval-generated client; mobile's `apiClient.get` returns the raw JSON
 * body, so the normalisers below validate the `{ success: true, data }`
 * envelope the server actually sends).
 *
 * Endpoints (verified against the server routes on this branch). Each module
 * is mounted under its own segment (`apps/server/src/api/routes.ts`:
 * `app.route("/item", itemRoutes)`, `"/itemCategory"`, `"/unit"`), and
 * `EXPO_PUBLIC_API_URL` carries only `/api`, so every path below names its
 * module. Without the segment the request goes to
 * `/api/organizations/{orgId}/items`, which no route matches: the server
 * answers 404 and the list renders its error state.
 * - GET /item/organizations/{orgId}/items
 *   (`apps/server/src/api/modules/item/hono-routes/list-items.route.ts`,
 *   operationId `listItems`, permission `read:item`)
 * - GET /item/organizations/{orgId}/items/{itemId}
 *   (`get-item.route.ts`, operationId `getItem`)
 * - POST /item/organizations/{orgId}/items
 *   (`create-item.route.ts`, operationId `createItem`, permission
 *   `create:item`)
 * - GET /itemCategory/organizations/{orgId}/item-categories
 *   (operationId `listItemCategories`, permission `read:item-category`)
 * - GET /unit/organizations/{orgId}/unit-options?limit=
 *   (operationId `listUnitOptions`, permission `read:unit`)
 *
 * Offline: `item` is NOT in `SYNC_WRITABLE_ENTITIES`
 * (`packages/contracts/src/sync/constants.ts`) — reference data is
 * server-owned and read-only offline. Item creation posts online via
 * `apiClient` and fails visibly offline; there is no outbox path for it.
 * Update/delete are PATCH/DELETE, which `apiClient` does not implement,
 * so no update/delete mutations exist in this module yet (see TODO.md).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreateItemSchema,
  ItemDtoSchema,
  ItemOffsetListResponseSchema,
  type CreateItemInput,
  type ItemDto,
  type ItemListItemDto,
} from '@avuny/contracts/item';
import {
  ItemCategoryOffsetListResponseSchema,
  type ItemCategoryDto,
} from '@avuny/contracts/item-category';
import {
  OptionListResponseSchema,
  type OptionDto,
} from '@avuny/contracts/common';
import {
  UnitOffsetListResponseSchema,
  type UnitDto,
} from '@avuny/contracts/unit';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';
import type { ItemStatus } from './types';

/* ------------------------- envelope normalisers ------------------------- */

const ItemListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ItemOffsetListResponseSchema,
});

const ItemEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ItemDtoSchema,
});

const ItemCategoryListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ItemCategoryOffsetListResponseSchema,
});

const UnitListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: UnitOffsetListResponseSchema,
});

const OptionListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: OptionListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering wrong rows. */
export const normalizeItemList = (data: unknown) =>
  ItemListEnvelopeSchema.parse(data).data;

/** Normalise one item: nullable fields stay `null`, never `undefined`. */
export function normalizeItem(data: ItemDto): ItemDto {
  return {
    ...data,
    description: data.description ?? null,
    reorderPoint: data.reorderPoint ?? null,
    sku: data.sku ?? null,
    barcode: data.barcode ?? null,
  };
}

export const normalizeItemResponse = (data: unknown): ItemDto =>
  normalizeItem(ItemEnvelopeSchema.parse(data).data);

export const normalizeItemCategoryList = (data: unknown) =>
  ItemCategoryListEnvelopeSchema.parse(data).data;

export const normalizeOptionList = (data: unknown): OptionDto[] =>
  OptionListEnvelopeSchema.parse(data).data.items;

export const normalizeUnitList = (data: unknown) =>
  UnitListEnvelopeSchema.parse(data).data;

/** The list query carries booleans as "true" / "false" strings. */
export function statusToIsActive(
  status: ItemStatus,
): 'true' | 'false' | undefined {
  return status === 'all' ? undefined : status === 'active' ? 'true' : 'false';
}

/* --------------------------------- queries --------------------------------- */

export type ItemListParams = {
  /** 1-based. */
  page: number;
  pageSize: number;
  status: ItemStatus;
  search: string;
  categoryId?: string;
  warehouseId?: string;
  locationId?: string;
};

export const getItemsQueryKey = (orgId: string, params: ItemListParams) =>
  ['items', orgId, params] as const;

export const getItemQueryKey = (orgId: string, itemId: string) =>
  ['items', orgId, itemId] as const;

export const getItemCategoriesQueryKey = (orgId: string) =>
  ['item-categories', orgId] as const;

export const getUnitOptionsQueryKey = (orgId: string) =>
  ['unit-options', orgId] as const;

export const getUnitsQueryKey = (orgId: string) => ['units', orgId] as const;

export function buildItemListQuery(params: ItemListParams): string {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  const isActive = statusToIsActive(params.status);
  if (isActive) query.set('isActive', isActive);
  if (params.search) query.set('search', params.search);
  if (params.categoryId) query.set('categoryId', params.categoryId);
  if (params.warehouseId) query.set('warehouseId', params.warehouseId);
  if (params.locationId) query.set('locationId', params.locationId);
  return query.toString();
}

const NO_ITEMS: ItemListItemDto[] = [];

export function useItemList(orgId: string, params: ItemListParams) {
  const query = useQuery({
    queryKey: getItemsQueryKey(orgId, params),
    queryFn: async () =>
      normalizeItemList(
        await apiClient.get(
          `/item/organizations/${orgId}/items?${buildItemListQuery(params)}`,
        ),
      ),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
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
    items: query.data?.items ?? NO_ITEMS,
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

export function useItem(
  orgId: string,
  itemId: string,
  options?: { enabled?: boolean },
) {
  const query = useQuery({
    queryKey: getItemQueryKey(orgId, itemId),
    queryFn: async () =>
      normalizeItemResponse(
        await apiClient.get(`/item/organizations/${orgId}/items/${itemId}`),
      ),
    enabled: options?.enabled ?? true,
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
    item: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

/** Item picker options (first 50, cursor API; optional name search). */
export function useItemOptions(orgId: string, search?: string) {
  const query = useQuery({
    queryKey: ['item-options', orgId, search ?? ''],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '50' });
      if (search) params.set('search', search);
      return normalizeOptionList(
        await apiClient.get(
          `/item/organizations/${orgId}/item-options?${params.toString()}`,
        ),
      );
    },
    staleTime: 5 * 60_000,
  });

  return {
    options: query.data ?? [],
    isLoading: query.isLoading,
  };
}

/** Categories for the list filter chips and the create-form picker (first 50). */
export function useItemCategories(orgId: string) {
  const query = useQuery({
    queryKey: getItemCategoriesQueryKey(orgId),
    queryFn: async () =>
      normalizeItemCategoryList(
        await apiClient.get(
          `/itemCategory/organizations/${orgId}/item-categories?page=1&pageSize=50`,
        ),
      ),
    staleTime: 5 * 60_000,
  });

  return {
    categories: (query.data?.items ?? []) as ItemCategoryDto[],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
  };
}

/** Units for the create-form base-unit picker (first 50, cursor API). */
export function useUnitOptions(orgId: string) {
  const query = useQuery({
    queryKey: getUnitOptionsQueryKey(orgId),
    queryFn: async () =>
      normalizeOptionList(
        await apiClient.get(`/unit/organizations/${orgId}/unit-options?limit=50`),
      ),
    staleTime: 5 * 60_000,
  });

  return {
    units: query.data ?? [],
    isLoading: query.isLoading,
  };
}

/** Full unit records (with symbols) for pickers that show them. */
export function useUnits(orgId: string) {
  const query = useQuery({
    queryKey: getUnitsQueryKey(orgId),
    queryFn: async () =>
      normalizeUnitList(
        await apiClient.get(`/unit/organizations/${orgId}/units?page=1&pageSize=50`),
      ),
    staleTime: 5 * 60_000,
  });

  return {
    units: (query.data?.items ?? []) as UnitDto[],
    isLoading: query.isLoading,
  };
}

/* -------------------------------- mutations ------------------------------- */

/** Validate a create payload against the contracts schema (no zodResolver: `@hookform/resolvers` is not installed and no new dependencies are allowed). */
export function validateCreateItem(
  values: unknown,
): { ok: true; data: CreateItemInput } | { ok: false; issues: z.ZodIssue[] } {
  const result = CreateItemSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, issues: result.error.issues };
}

export function useCreateItemMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateItemInput) =>
      normalizeItemResponse(
        await apiClient.post(`/item/organizations/${orgId}/items`, input),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['items', orgId] });
    },
  });
}
