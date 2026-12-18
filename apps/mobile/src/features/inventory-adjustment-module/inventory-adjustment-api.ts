/**
 * Inventory adjustment API layer — the only file in this feature that
 * knows the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors
 * `apps/web/src/features/inventory-adjustment-module/inventory-adjustment-api.ts`
 * (which uses the Orval-generated client; mobile's `apiClient.get`
 * returns the raw JSON body, so the normalisers below validate the
 * `{ success: true, data }` envelope the server actually sends).
 *
 * Endpoints (verified against the server routes on this branch):
 * - GET /organizations/{orgId}/inventory-adjustments
 *   (`apps/server/src/api/modules/inventory-adjustment/hono-routes/list-inventory-adjustments.route.ts`,
 *   operationId `listInventoryAdjustments`, permission `read:inventory-adjustment`)
 * - GET /organizations/{orgId}/inventory-adjustments/{id}
 *   (`get-inventory-adjustment.route.ts`, operationId `getInventoryAdjustment`)
 * - POST /organizations/{orgId}/inventory-adjustments
 *   (`create-inventory-adjustment.route.ts`, operationId
 *   `createInventoryAdjustment`, permission `create:inventory-adjustment`)
 * - POST /organizations/{orgId}/inventory-adjustments/{id}/confirm
 *   (`confirm-inventory-adjustment.route.ts`, permission `confirm:inventory-adjustment`)
 * - POST /organizations/{orgId}/inventory-adjustments/{id}/cancel
 *   (`cancel-inventory-adjustment.route.ts`, permission `cancel:inventory-adjustment`)
 * - GET /organizations/{orgId}/inventory-adjustments/reasons
 *   (`list-inventory-adjustment-reasons.route.ts`)
 * - GET /organizations/{orgId}/inventory-adjustments/snapshot
 *   (`get-stock-snapshot.route.ts`, operationId `getInventoryAdjustmentSnapshot`)
 * - GET /organizations/{orgId}/location-options?warehouseId=
 *   (warehouse-location module, operationId `listWarehouseLocationOptions`)
 * - GET /organizations/{orgId}/unit-collections/{collectionId}
 *   (unit-collection module, operationId `getUnitCollection`)
 *
 * Draft/confirm flow: create saves a DRAFT (no stock effect); confirm
 * posts the stock movement + journal entry server-side. The phone never
 * posts stock directly. Adjustments are not a sync entity, so all of
 * this is online-only and fails visibly offline.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreateInventoryAdjustmentSchema,
  InventoryAdjustmentDtoSchema,
  InventoryAdjustmentOffsetListResponseSchema,
  InventoryAdjustmentReasonListResponseSchema,
  StockSnapshotDtoSchema,
  type CreateInventoryAdjustmentInput,
  type InventoryAdjustmentDto,
  type InventoryAdjustmentListItemDto,
  type InventoryAdjustmentReasonDto,
  type StockSnapshotDto,
  type StockSnapshotQuery,
} from '@avuny/contracts/inventory-adjustment';
import { OptionListResponseSchema, type OptionDto } from '@avuny/contracts/common';
import {
  UnitCollectionDtoSchema,
  type UnitCollectionDto,
} from '@avuny/contracts/unit-collection';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';
import type { InventoryAdjustmentStatusFilter } from './types';

/* ------------------------- envelope normalisers ------------------------- */

const AdjustmentListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: InventoryAdjustmentOffsetListResponseSchema,
});

const AdjustmentEnvelopeSchema = z.object({
  success: z.literal(true),
  data: InventoryAdjustmentDtoSchema,
});

const AdjustmentReasonListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: InventoryAdjustmentReasonListResponseSchema,
});

const StockSnapshotEnvelopeSchema = z.object({
  success: z.literal(true),
  data: StockSnapshotDtoSchema,
});

const LocationOptionListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: OptionListResponseSchema,
});

const UnitCollectionEnvelopeSchema = z.object({
  success: z.literal(true),
  data: UnitCollectionDtoSchema,
});

/** Reject a malformed list envelope rather than rendering wrong rows. */
export const normalizeAdjustmentList = (data: unknown) =>
  AdjustmentListEnvelopeSchema.parse(data).data;

export const normalizeAdjustment = (data: unknown): InventoryAdjustmentDto =>
  AdjustmentEnvelopeSchema.parse(data).data;

export const normalizeAdjustmentReasons = (
  data: unknown,
): InventoryAdjustmentReasonDto[] =>
  AdjustmentReasonListEnvelopeSchema.parse(data).data.items;

export const normalizeStockSnapshot = (data: unknown): StockSnapshotDto =>
  StockSnapshotEnvelopeSchema.parse(data).data;

export const normalizeLocationOptions = (data: unknown): OptionDto[] =>
  LocationOptionListEnvelopeSchema.parse(data).data.items;

export const normalizeUnitCollection = (data: unknown): UnitCollectionDto =>
  UnitCollectionEnvelopeSchema.parse(data).data;

/** Validate a create payload against the contracts schema (no zodResolver in this app). */
export function validateCreateAdjustment(
  values: unknown,
):
  | { ok: true; data: CreateInventoryAdjustmentInput }
  | { ok: false; issues: z.ZodIssue[] } {
  const result = CreateInventoryAdjustmentSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, issues: result.error.issues };
}

/* --------------------------------- queries --------------------------------- */

export type AdjustmentListParams = {
  /** 1-based. */
  page: number;
  pageSize: number;
  status: InventoryAdjustmentStatusFilter;
  search: string;
  warehouseId?: string;
  reasonId?: string;
};

export const getAdjustmentsQueryKey = (orgId: string, params: AdjustmentListParams) =>
  ['inventory-adjustments', orgId, params] as const;

export const getAdjustmentQueryKey = (orgId: string, adjustmentId: string) =>
  ['inventory-adjustments', orgId, adjustmentId] as const;

export const getAdjustmentReasonsQueryKey = (orgId: string) =>
  ['inventory-adjustments', orgId, 'reasons'] as const;

export const getStockSnapshotQueryKey = (orgId: string, query: StockSnapshotQuery) =>
  ['inventory-adjustments', orgId, 'snapshot', query] as const;

export const getLocationOptionsQueryKey = (orgId: string, warehouseId: string) =>
  ['location-options', orgId, warehouseId] as const;

export const getUnitCollectionQueryKey = (orgId: string, collectionId: string) =>
  ['unit-collections', orgId, collectionId] as const;

export function buildAdjustmentListQuery(params: AdjustmentListParams): string {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.status !== 'all') query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  if (params.warehouseId) query.set('warehouseId', params.warehouseId);
  if (params.reasonId) query.set('reasonId', params.reasonId);
  return query.toString();
}

function noRetryOnClientError(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.status === 404 || error.status === 422)
  ) {
    return false;
  }
  return failureCount < 2;
}

const NO_ADJUSTMENTS: InventoryAdjustmentListItemDto[] = [];

export function useAdjustmentList(orgId: string, params: AdjustmentListParams) {
  const query = useQuery({
    queryKey: getAdjustmentsQueryKey(orgId, params),
    queryFn: async () =>
      normalizeAdjustmentList(
        await apiClient.get(
          `/organizations/${orgId}/inventory-adjustments?${buildAdjustmentListQuery(params)}`,
        ),
      ),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });

  return {
    adjustments: query.data?.items ?? NO_ADJUSTMENTS,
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

export function useAdjustment(orgId: string, adjustmentId: string) {
  const query = useQuery({
    queryKey: getAdjustmentQueryKey(orgId, adjustmentId),
    queryFn: async () =>
      normalizeAdjustment(
        await apiClient.get(
          `/organizations/${orgId}/inventory-adjustments/${adjustmentId}`,
        ),
      ),
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });

  return {
    adjustment: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useAdjustmentReasons(orgId: string) {
  const query = useQuery({
    queryKey: getAdjustmentReasonsQueryKey(orgId),
    queryFn: async () =>
      normalizeAdjustmentReasons(
        await apiClient.get(`/organizations/${orgId}/inventory-adjustments/reasons`),
      ),
    staleTime: 5 * 60_000,
  });

  return {
    reasons: query.data ?? [],
    isLoading: query.isLoading,
  };
}

/** System quantity + snapshot token for one line. Enabled only when the line is fully specified. */
export function useStockSnapshot(
  orgId: string,
  query: StockSnapshotQuery | null,
) {
  const result = useQuery({
    queryKey: getStockSnapshotQueryKey(
      orgId,
      query ?? { warehouseId: '', itemId: '', locationId: '', unitId: '' },
    ),
    queryFn: async () => {
      if (!query) throw new Error('Snapshot query is required');
      const params = new URLSearchParams({
        warehouseId: query.warehouseId,
        itemId: query.itemId,
        locationId: query.locationId,
        unitId: query.unitId,
      });
      if (query.batchId) params.set('batchId', query.batchId);
      return normalizeStockSnapshot(
        await apiClient.get(
          `/organizations/${orgId}/inventory-adjustments/snapshot?${params.toString()}`,
        ),
      );
    },
    enabled: query !== null,
    staleTime: 30_000,
    retry: noRetryOnClientError,
  });

  return {
    snapshot: result.data ?? null,
    isLoading: result.isLoading,
    isError: result.isError,
    error: result.error,
    refetch: result.refetch,
  };
}

/** Stockable locations of one warehouse for line pickers (first 50). */
export function useLocationOptions(orgId: string, warehouseId: string | null) {
  const query = useQuery({
    queryKey: getLocationOptionsQueryKey(orgId, warehouseId ?? ''),
    queryFn: async () => {
      if (!warehouseId) return [];
      return normalizeLocationOptions(
        await apiClient.get(
          `/organizations/${orgId}/location-options?warehouseId=${warehouseId}&limit=50`,
        ),
      );
    },
    enabled: warehouseId !== null,
    staleTime: 5 * 60_000,
  });

  return {
    locations: query.data ?? [],
    isLoading: query.isLoading,
  };
}

/** Units of an item's collection, for the line unit picker. */
export function useUnitCollection(orgId: string, collectionId: string | null) {
  const query = useQuery({
    queryKey: getUnitCollectionQueryKey(orgId, collectionId ?? ''),
    queryFn: async () => {
      if (!collectionId) throw new Error('Collection id is required');
      return normalizeUnitCollection(
        await apiClient.get(`/organizations/${orgId}/unit-collections/${collectionId}`),
      );
    },
    enabled: collectionId !== null,
    staleTime: 5 * 60_000,
  });

  return {
    collection: query.data ?? null,
    isLoading: query.isLoading,
  };
}

/* -------------------------------- mutations ------------------------------- */

export function useCreateAdjustmentMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateInventoryAdjustmentInput) =>
      normalizeAdjustment(
        await apiClient.post(`/organizations/${orgId}/inventory-adjustments`, input),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['inventory-adjustments', orgId],
      });
    },
  });
}

/** Confirm posts the stock movement + journal entry server-side. */
export function useConfirmAdjustmentMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (adjustmentId: string) =>
      normalizeAdjustment(
        await apiClient.post(
          `/organizations/${orgId}/inventory-adjustments/${adjustmentId}/confirm`,
          {},
        ),
      ),
    onSuccess: (_data, adjustmentId) => {
      void queryClient.invalidateQueries({
        queryKey: getAdjustmentQueryKey(orgId, adjustmentId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-adjustments', orgId],
      });
    },
  });
}

export function useCancelAdjustmentMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (adjustmentId: string) =>
      normalizeAdjustment(
        await apiClient.post(
          `/organizations/${orgId}/inventory-adjustments/${adjustmentId}/cancel`,
          {},
        ),
      ),
    onSuccess: (_data, adjustmentId) => {
      void queryClient.invalidateQueries({
        queryKey: getAdjustmentQueryKey(orgId, adjustmentId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-adjustments', orgId],
      });
    },
  });
}
