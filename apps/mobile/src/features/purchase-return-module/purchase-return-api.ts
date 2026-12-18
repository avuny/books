/**
 * Purchase return API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors the dashboard-module pattern: the mobile normalisers
 * validate the `{ success: true, data }` envelope the server actually
 * sends and return the payload. A value that does not parse is an error,
 * never a plausible empty list.
 *
 * Endpoints (verified against the server routes on this branch;
 * mount `/purchaseReturn` in `apps/server/src/api/routes.ts`, route
 * paths in `apps/server/src/api/modules/purchase-return/hono-routes/`):
 * - GET  /purchaseReturn/organizations/{orgId}/purchase-receipts/{id}/returns
 * - GET  /purchaseReturn/organizations/{orgId}/purchase-receipts/{id}/returnable
 * - POST /purchaseReturn/organizations/{orgId}/purchase-receipts/{id}/returns
 * - GET  /purchaseReturn/organizations/{orgId}/purchase-returns/{id}
 *
 * A created return is DRAFT — posting (which takes the stock back out
 * and writes the journal) is a separate server action and is never
 * done from the phone.
 *
 * Offline: `purchase_return` is NOT in SYNC_WRITABLE_ENTITIES
 * (`packages/contracts/src/sync/constants.ts`). Creating a return posts
 * online via `apiClient` and needs connectivity; the form says so.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreatePurchaseReturnSchema,
  PurchaseReturnDtoSchema,
  PurchaseReturnListResponseSchema,
  ReturnableResponseSchema,
  type CreatePurchaseReturnInput,
  type PurchaseReturnDto,
  type PurchaseReturnListResponse,
  type ReturnableResponse,
} from '@avuny/contracts/purchase-return';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const PurchaseReturnListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseReturnListResponseSchema,
});

const PurchaseReturnEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseReturnDtoSchema,
});

const ReturnableEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ReturnableResponseSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizePurchaseReturnList = (
  data: unknown,
): PurchaseReturnListResponse =>
  PurchaseReturnListEnvelopeSchema.parse(data).data;

/** Reject a malformed detail envelope rather than rendering a wrong return. */
export const normalizePurchaseReturn = (data: unknown): PurchaseReturnDto =>
  PurchaseReturnEnvelopeSchema.parse(data).data;

/** Reject a malformed returnable envelope rather than offering wrong quantities. */
export const normalizeReturnable = (data: unknown): ReturnableResponse =>
  ReturnableEnvelopeSchema.parse(data).data;

/** A 403/404/422 is a permission, unknown-record or validation answer, not a transient failure: do not retry it. Mirrors the dashboard-module retry rule. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.status === 404 || error.status === 422)
  ) {
    return false;
  }
  return failureCount < 2;
}

/* --------------------------------- queries --------------------------------- */

export const getPurchaseReturnListQueryKey = (
  orgId: string,
  receiptId: string,
) => ['purchase-returns', orgId, 'receipt', receiptId] as const;

export const getPurchaseReturnQueryKey = (orgId: string, returnId: string) =>
  ['purchase-returns', orgId, returnId] as const;

export const getReturnableQueryKey = (orgId: string, receiptId: string) =>
  ['purchase-returns', orgId, 'receipt', receiptId, 'returnable'] as const;

/** Returns of one purchase receipt — the only list the server offers. */
export function usePurchaseReturns(
  orgId: string,
  receiptId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseReturnListQueryKey(orgId, receiptId),
    queryFn: async () =>
      normalizePurchaseReturnList(
        await apiClient.get(
          `/purchaseReturn/organizations/${orgId}/purchase-receipts/${receiptId}/returns`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function usePurchaseReturn(
  orgId: string,
  returnId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseReturnQueryKey(orgId, returnId),
    queryFn: async () =>
      normalizePurchaseReturn(
        await apiClient.get(
          `/purchaseReturn/organizations/${orgId}/purchase-returns/${returnId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/**
 * What can still be returned from a receipt, per receipt line, split by
 * billed/unbilled buckets. Quantities are BASE quantities; the form
 * converts them to the receipt line's unit (see lib/returnable.ts).
 */
export function useReturnable(
  orgId: string,
  receiptId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getReturnableQueryKey(orgId, receiptId),
    queryFn: async () =>
      normalizeReturnable(
        await apiClient.get(
          `/purchaseReturn/organizations/${orgId}/purchase-receipts/${receiptId}/returnable`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/* --------------------------------- mutations --------------------------------- */

/**
 * Create a DRAFT purchase return against a posted receipt. Online only
 * (see the header note). The payload is validated against the contracts
 * schema before it is sent. Cost is never typed: the stock engine
 * decides it at post.
 */
export function useCreatePurchaseReturn(orgId: string, receiptId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePurchaseReturnInput) => {
      const body = CreatePurchaseReturnSchema.parse(input);
      return normalizePurchaseReturn(
        await apiClient.post(
          `/purchaseReturn/organizations/${orgId}/purchase-receipts/${receiptId}/returns`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['purchase-returns', orgId],
      });
    },
  });
}
