/**
 * Purchase receipt API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors the dashboard-module pattern: the mobile normalisers
 * validate the `{ success: true, data }` envelope the server actually
 * sends and return the payload. A value that does not parse is an error,
 * never a plausible empty list.
 *
 * Endpoints (verified against the server routes on this branch;
 * mount `/purchaseReceipt` in `apps/server/src/api/routes.ts`, route
 * paths in `apps/server/src/api/modules/purchase-receipt/hono-routes/`):
 * - GET /purchaseReceipt/organizations/{orgId}/purchase-orders/{orderId}/receipts
 * - GET /purchaseReceipt/organizations/{orgId}/purchase-receipts/{id}
 *
 * There is NO global receipt list endpoint: receipts are listed per
 * purchase order only. The mobile receipts list is therefore always
 * scoped to an order (reached from the order detail), and the
 * create-bill form picks a receipt the same way — vendor, then order,
 * then receipt. A global "all receipts" screen would need a backend
 * addition; see TODO.md.
 *
 * Receipts are read-only on mobile in this phase: creating a receipt
 * posts stock (it is a stock-affecting document) and the capture flow
 * for it is not built; the list/detail screens are the scope. See
 * TODO.md.
 */
import { useQuery } from '@tanstack/react-query';
import {
  PurchaseReceiptDtoSchema,
  PurchaseReceiptListResponseSchema,
  type PurchaseReceiptDto,
  type PurchaseReceiptListResponse,
} from '@avuny/contracts/purchase-receipt';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const PurchaseReceiptListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseReceiptListResponseSchema,
});

const PurchaseReceiptEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseReceiptDtoSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizePurchaseReceiptList = (
  data: unknown,
): PurchaseReceiptListResponse =>
  PurchaseReceiptListEnvelopeSchema.parse(data).data;

/** Reject a malformed detail envelope rather than rendering a wrong receipt. */
export const normalizePurchaseReceipt = (data: unknown): PurchaseReceiptDto =>
  PurchaseReceiptEnvelopeSchema.parse(data).data;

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

export const getPurchaseReceiptListQueryKey = (
  orgId: string,
  orderId: string,
) => ['purchase-receipts', orgId, 'order', orderId] as const;

export const getPurchaseReceiptQueryKey = (orgId: string, receiptId: string) =>
  ['purchase-receipts', orgId, receiptId] as const;

/** Receipts of one purchase order — the only list the server offers. */
export function usePurchaseReceipts(
  orgId: string,
  orderId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseReceiptListQueryKey(orgId, orderId),
    queryFn: async () =>
      normalizePurchaseReceiptList(
        await apiClient.get(
          `/purchaseReceipt/organizations/${orgId}/purchase-orders/${orderId}/receipts`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function usePurchaseReceipt(
  orgId: string,
  receiptId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseReceiptQueryKey(orgId, receiptId),
    queryFn: async () =>
      normalizePurchaseReceipt(
        await apiClient.get(
          `/purchaseReceipt/organizations/${orgId}/purchase-receipts/${receiptId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}
