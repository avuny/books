/**
 * Inventory transfer API layer — the only file in this feature that
 * knows the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors
 * `apps/web/src/features/inventory-transfer-module/inventory-transfer-api.ts`
 * (which uses the Orval-generated client; mobile's `apiClient.get`
 * returns the raw JSON body, so the normalisers below validate the
 * `{ success: true, data }` envelope the server actually sends).
 *
 * Endpoints (verified against the server routes on this branch —
 * `apps/server/src/api/modules/inventory-transfer/hono-routes/index.ts`,
 * mounted at `/inventoryTransfer`):
 * - GET /organizations/{orgId}/inventory-transfers (operationId
 *   `listInventoryTransfers`, permission `read:inventory-transfer`)
 * - GET /organizations/{orgId}/inventory-transfers/{id} (`getInventoryTransfer`)
 * - POST /organizations/{orgId}/inventory-transfers (`createInventoryTransfer`,
 *   permission `create:inventory-transfer`)
 * - POST /organizations/{orgId}/inventory-transfers/{id}/dispatch
 *   (`dispatchInventoryTransfer`, permission `dispatch:inventory-transfer`)
 * - POST /{id}/receive (`receiveInventoryTransfer`, `receive:inventory-transfer`)
 * - POST /{id}/return (`returnInventoryTransfer`, `return:inventory-transfer`)
 * - POST /{id}/close-short (`closeShortInventoryTransfer`, `close_short:inventory-transfer`)
 * - POST /{id}/reverse (`reverseInventoryTransfer`, `reverse:inventory-transfer`)
 * - POST /{id}/cancel (`cancelInventoryTransfer`, `cancel:inventory-transfer`)
 *
 * Lifecycle: create a DRAFT → dispatch (stock in transit) → receive /
 * return / close-short. All stock effects are server-side; the phone
 * never posts stock directly. Transfers are not a sync entity, so all
 * of this is online-only and fails visibly offline.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreateInventoryTransferSchema,
  InventoryTransferDtoSchema,
  InventoryTransferOffsetListResponseSchema,
  type CreateInventoryTransferInput,
  type InventoryTransferDto,
  type InventoryTransferListItemDto,
  type ReceiveInventoryTransferInput,
} from '@avuny/contracts/inventory-transfer';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';
import type { InventoryTransferStatusFilter } from './types';

/* ------------------------- envelope normalisers ------------------------- */

const TransferListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: InventoryTransferOffsetListResponseSchema,
});

const TransferEnvelopeSchema = z.object({
  success: z.literal(true),
  data: InventoryTransferDtoSchema,
});

/** Reject a malformed list envelope rather than rendering wrong rows. */
export const normalizeTransferList = (data: unknown) =>
  TransferListEnvelopeSchema.parse(data).data;

export const normalizeTransfer = (data: unknown): InventoryTransferDto =>
  TransferEnvelopeSchema.parse(data).data;

/** Validate a create payload against the contracts schema (no zodResolver in this app). */
export function validateCreateTransfer(
  values: unknown,
):
  | { ok: true; data: CreateInventoryTransferInput }
  | { ok: false; issues: z.ZodIssue[] } {
  const result = CreateInventoryTransferSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, issues: result.error.issues };
}

/* --------------------------------- queries --------------------------------- */

export type TransferListParams = {
  /** 1-based. */
  page: number;
  pageSize: number;
  status: InventoryTransferStatusFilter;
  search: string;
  sourceWarehouseId?: string;
  destinationWarehouseId?: string;
};

export const getTransfersQueryKey = (orgId: string, params: TransferListParams) =>
  ['inventory-transfers', orgId, params] as const;

export const getTransferQueryKey = (orgId: string, transferId: string) =>
  ['inventory-transfers', orgId, transferId] as const;

export function buildTransferListQuery(params: TransferListParams): string {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.status !== 'all') query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  if (params.sourceWarehouseId) query.set('sourceWarehouseId', params.sourceWarehouseId);
  if (params.destinationWarehouseId)
    query.set('destinationWarehouseId', params.destinationWarehouseId);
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

const NO_TRANSFERS: InventoryTransferListItemDto[] = [];

export function useTransferList(orgId: string, params: TransferListParams) {
  const query = useQuery({
    queryKey: getTransfersQueryKey(orgId, params),
    queryFn: async () =>
      normalizeTransferList(
        await apiClient.get(
          `/organizations/${orgId}/inventory-transfers?${buildTransferListQuery(params)}`,
        ),
      ),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });

  return {
    transfers: query.data?.items ?? NO_TRANSFERS,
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

export function useTransfer(orgId: string, transferId: string) {
  const query = useQuery({
    queryKey: getTransferQueryKey(orgId, transferId),
    queryFn: async () =>
      normalizeTransfer(
        await apiClient.get(
          `/organizations/${orgId}/inventory-transfers/${transferId}`,
        ),
      ),
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });

  return {
    transfer: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

/* -------------------------------- mutations ------------------------------- */

function useTransferAction(orgId: string, action: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (transferId: string) =>
      normalizeTransfer(
        await apiClient.post(
          `/organizations/${orgId}/inventory-transfers/${transferId}/${action}`,
          {},
        ),
      ),
    onSuccess: (_data, transferId) => {
      void queryClient.invalidateQueries({
        queryKey: getTransferQueryKey(orgId, transferId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-transfers', orgId],
      });
    },
  });
}

export function useCreateTransferMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateInventoryTransferInput) =>
      normalizeTransfer(
        await apiClient.post(`/organizations/${orgId}/inventory-transfers`, input),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['inventory-transfers', orgId],
      });
    },
  });
}

/** Dispatch every line in full (the server treats an omitted `lines` body that way). */
export function useDispatchTransferMutation(orgId: string) {
  return useTransferAction(orgId, 'dispatch');
}

/** Receive lines. The caller builds the lines from the transfer's allocations. */
export function useReceiveTransferMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      transferId,
      input,
    }: {
      transferId: string;
      input: ReceiveInventoryTransferInput;
    }) =>
      normalizeTransfer(
        await apiClient.post(
          `/organizations/${orgId}/inventory-transfers/${transferId}/receive`,
          input,
        ),
      ),
    onSuccess: (_data, { transferId }) => {
      void queryClient.invalidateQueries({
        queryKey: getTransferQueryKey(orgId, transferId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-transfers', orgId],
      });
    },
  });
}

/** Return everything still in transit to the source (omitted `lines` = all pending). */
export function useReturnTransferMutation(orgId: string) {
  return useTransferAction(orgId, 'return');
}

/** Write off everything still in transit as lost (omitted `lines` = all pending). */
export function useCloseShortTransferMutation(orgId: string) {
  return useTransferAction(orgId, 'close-short');
}

/** Reverse a dispatch before anything was received. */
export function useReverseTransferMutation(orgId: string) {
  return useTransferAction(orgId, 'reverse');
}

export function useCancelTransferMutation(orgId: string) {
  return useTransferAction(orgId, 'cancel');
}
