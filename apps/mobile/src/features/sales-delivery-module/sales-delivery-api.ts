/**
 * Sales-delivery API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope.
 *
 * Endpoints (verified against the server routes on this branch,
 * `apps/server/src/api/modules/sales-delivery/hono-routes/`):
 * - GET /organizations/{orgId}/sales-orders/{id}/deliveries
 * - GET /organizations/{orgId}/sales-deliveries/{id}
 *
 * There is no top-level deliveries list: deliveries are always
 * listed per sales order. Delivery is NOT sync-writable
 * (`SYNC_WRITABLE_ENTITIES` has no `sales_delivery`), so there is no
 * offline create — list/detail are online reads only.
 */
import { useQuery } from '@tanstack/react-query';
import {
  SalesDeliveryDtoSchema,
  SalesDeliveryListResponseSchema,
  type SalesDeliveryDto,
} from '@avuny/contracts/sales-delivery';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const SalesDeliveryListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesDeliveryListResponseSchema,
});

const SalesDeliveryEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesDeliveryDtoSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeSalesDeliveryList = (data: unknown) =>
  SalesDeliveryListEnvelopeSchema.parse(data).data;

/** Reject a malformed delivery envelope rather than rendering a wrong record. */
export const normalizeSalesDelivery = (data: unknown): SalesDeliveryDto =>
  SalesDeliveryEnvelopeSchema.parse(data).data;

/* ------------------------------ query keys ------------------------------ */

export const getSalesDeliveriesQueryKey = (orgId: string, orderId: string) =>
  ['sales-deliveries', orgId, 'order', orderId] as const;

export const getSalesDeliveryQueryKey = (orgId: string, deliveryId: string) =>
  ['sales-deliveries', orgId, deliveryId] as const;

const noRetryOnClientError = (
  failureCount: number,
  error: unknown,
): boolean => {
  if (
    error instanceof ApiError &&
    (error.status === 403 || error.status === 404 || error.status === 422)
  ) {
    return false;
  }
  return failureCount < 2;
};

/* --------------------------------- hooks --------------------------------- */

/** Deliveries of one sales order, in server order. */
export function useSalesDeliveries(
  orgId: string,
  orderId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getSalesDeliveriesQueryKey(orgId, orderId),
    queryFn: async () =>
      normalizeSalesDeliveryList(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-orders/${encodeURIComponent(orderId)}/deliveries`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export function useSalesDelivery(
  orgId: string,
  deliveryId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getSalesDeliveryQueryKey(orgId, deliveryId),
    queryFn: async () =>
      normalizeSalesDelivery(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-deliveries/${encodeURIComponent(deliveryId)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}
