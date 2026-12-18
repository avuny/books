/**
 * Purchase order API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors apps/web/src/features/purchase-order-module/purchase-order-api.ts
 * (which uses the Orval-generated client) and the dashboard-module
 * pattern: the mobile normalisers validate the `{ success: true, data }`
 * envelope the server actually sends and return the payload. A value that
 * does not parse is an error, never a plausible empty list.
 *
 * Endpoints (verified against the server routes on this branch;
 * mounts in `apps/server/src/api/routes.ts`, route paths in
 * `apps/server/src/api/modules/<module>/hono-routes/`):
 * - GET  /purchaseOrder/organizations/{orgId}/purchase-orders?page=&pageSize=&search=&partyId=&status=
 * - GET  /purchaseOrder/organizations/{orgId}/purchase-orders/{id}
 * - GET  /purchaseOrder/organizations/{orgId}/purchase-orders/number-preview
 *   (advisory next number + org-local `today` for date defaults + currency)
 * - POST /purchaseOrder/organizations/{orgId}/purchase-orders
 * Pickers the create form needs (all real, read-only):
 * - GET  /item/organizations/{orgId}/items?search=&isActive=true
 *   (line unit is the item's base unit — the list DTO carries no other
 *   units of the collection; ordering in a non-base unit is web-only
 *   for now, see TODO.md)
 * - GET  /warehouse/organizations/{orgId}/warehouses?isActive=true
 * - GET  /warehouseLocation/organizations/{orgId}/locations?warehouseId=&usable=true
 *   (stockable, active, in an active warehouse, not effectively blocked)
 * - GET  /paymentTerm/organizations/{orgId}/payment-terms
 *
 * Offline: `purchase_order` is NOT in SYNC_WRITABLE_ENTITIES
 * (`packages/contracts/src/sync/constants.ts`). Creating an order
 * therefore posts online via `apiClient` and needs connectivity; the
 * form says so. A created order is DRAFT — confirming is a separate
 * server action and is never done from the phone.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ItemOffsetListResponseSchema, type ItemListItemDto } from '@avuny/contracts/item';
import {
  PaymentTermListResponseSchema,
  type PaymentTermDto,
} from '@avuny/contracts/payment-term';
import {
  CreatePurchaseOrderSchema,
  PurchaseOrderDtoSchema,
  PurchaseOrderNumberPreviewDtoSchema,
  PurchaseOrderOffsetListResponseSchema,
  type CreatePurchaseOrderInput,
  type PurchaseOrderDto,
  type PurchaseOrderNumberPreviewDto,
  type PurchaseOrderOffsetListResponse,
  type PurchaseOrderStatus,
} from '@avuny/contracts/purchase-order';
import {
  WarehouseLocationOffsetListResponseSchema,
  type WarehouseLocationListItemDto,
} from '@avuny/contracts/warehouse-location';
import {
  WarehouseOffsetListResponseSchema,
  type WarehouseListItemDto,
} from '@avuny/contracts/warehouse';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const PurchaseOrderListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseOrderOffsetListResponseSchema,
});

const PurchaseOrderEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseOrderDtoSchema,
});

const NumberPreviewEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PurchaseOrderNumberPreviewDtoSchema,
});

const ItemListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ItemOffsetListResponseSchema,
});

const WarehouseListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: WarehouseOffsetListResponseSchema,
});

const LocationListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: WarehouseLocationOffsetListResponseSchema,
});

const PaymentTermListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PaymentTermListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizePurchaseOrderList = (
  data: unknown,
): PurchaseOrderOffsetListResponse =>
  PurchaseOrderListEnvelopeSchema.parse(data).data;

/** Reject a malformed detail envelope rather than rendering a wrong order. */
export const normalizePurchaseOrder = (data: unknown): PurchaseOrderDto =>
  PurchaseOrderEnvelopeSchema.parse(data).data;

/** Reject a malformed preview envelope rather than defaulting a wrong date. */
export const normalizeNumberPreview = (
  data: unknown,
): PurchaseOrderNumberPreviewDto => NumberPreviewEnvelopeSchema.parse(data).data;

/** Reject a malformed item envelope rather than rendering wrong picker rows. */
export const normalizeItemList = (data: unknown): ItemListItemDto[] =>
  ItemListEnvelopeSchema.parse(data).data.items;

/** Reject a malformed warehouse envelope rather than rendering wrong picker rows. */
export const normalizeWarehouseList = (data: unknown): WarehouseListItemDto[] =>
  WarehouseListEnvelopeSchema.parse(data).data.items;

/** Reject a malformed location envelope rather than rendering wrong picker rows. */
export const normalizeLocationList = (
  data: unknown,
): WarehouseLocationListItemDto[] =>
  LocationListEnvelopeSchema.parse(data).data.items;

/** Reject a malformed payment-term envelope rather than rendering wrong picker rows. */
export const normalizePaymentTermList = (data: unknown): PaymentTermDto[] =>
  PaymentTermListEnvelopeSchema.parse(data).data.items;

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

export type PurchaseOrderFilters = {
  search?: string;
  status?: PurchaseOrderStatus;
  partyId?: string;
  page?: number;
};

export const getPurchaseOrderListQueryKey = (
  orgId: string,
  filters: PurchaseOrderFilters = {},
) => ['purchase-orders', orgId, filters] as const;

export const getPurchaseOrderQueryKey = (orgId: string, orderId: string) =>
  ['purchase-orders', orgId, orderId] as const;

export const getPurchaseOrderNumberPreviewQueryKey = (orgId: string) =>
  ['purchase-orders', orgId, 'number-preview'] as const;

function buildPurchaseOrderListQuery(filters: PurchaseOrderFilters): string {
  const query = new URLSearchParams({
    page: String(filters.page ?? 1),
    pageSize: '20',
  });
  if (filters.search?.trim()) query.set('search', filters.search.trim());
  if (filters.status) query.set('status', filters.status);
  if (filters.partyId) query.set('partyId', filters.partyId);
  return query.toString();
}

export function usePurchaseOrders(
  orgId: string,
  filters: PurchaseOrderFilters = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseOrderListQueryKey(orgId, filters),
    queryFn: async () =>
      normalizePurchaseOrderList(
        await apiClient.get(
          `/purchaseOrder/organizations/${orgId}/purchase-orders?${buildPurchaseOrderListQuery(filters)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function usePurchaseOrder(
  orgId: string,
  orderId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseOrderQueryKey(orgId, orderId),
    queryFn: async () =>
      normalizePurchaseOrder(
        await apiClient.get(
          `/purchaseOrder/organizations/${orgId}/purchase-orders/${orderId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/** Advisory next number + org-local today + currency, for create-form defaults. */
export function usePurchaseOrderNumberPreview(
  orgId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPurchaseOrderNumberPreviewQueryKey(orgId),
    queryFn: async () =>
      normalizeNumberPreview(
        await apiClient.get(
          `/purchaseOrder/organizations/${orgId}/purchase-orders/number-preview`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/* --------------------------------- pickers --------------------------------- */

export function useItems(
  orgId: string,
  search?: string,
  options?: { enabled?: boolean },
) {
  const query = new URLSearchParams({
    page: '1',
    pageSize: '20',
    isActive: 'true',
  });
  if (search?.trim()) query.set('search', search.trim());
  return useQuery({
    queryKey: ['items', orgId, 'picker', search ?? ''],
    queryFn: async () =>
      normalizeItemList(
        await apiClient.get(
          `/item/organizations/${orgId}/items?${query.toString()}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useWarehouses(orgId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['warehouses', orgId],
    queryFn: async () =>
      normalizeWarehouseList(
        await apiClient.get(
          `/warehouse/organizations/${orgId}/warehouses?page=1&pageSize=50&isActive=true`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/** Usable (stockable, active, unblocked) locations of one warehouse, for order lines. */
export function useLocations(
  orgId: string,
  warehouseId: string | null,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['locations', orgId, warehouseId ?? ''],
    queryFn: async () =>
      normalizeLocationList(
        await apiClient.get(
          `/warehouseLocation/organizations/${orgId}/locations?warehouseId=${warehouseId}&usable=true&page=1&pageSize=50`,
        ),
      ),
    enabled: (options?.enabled ?? true) && Boolean(warehouseId),
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function usePaymentTerms(orgId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['payment-terms', orgId],
    queryFn: async () =>
      normalizePaymentTermList(
        await apiClient.get(
          `/paymentTerm/organizations/${orgId}/payment-terms`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/* --------------------------------- mutations --------------------------------- */

/**
 * Create a DRAFT purchase order. Online only (see the header note):
 * purchase orders are not sync-writable. The payload is validated
 * against the contracts schema before it is sent.
 */
export function useCreatePurchaseOrder(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePurchaseOrderInput) => {
      const body = CreatePurchaseOrderSchema.parse(input);
      return normalizePurchaseOrder(
        await apiClient.post(
          `/purchaseOrder/organizations/${orgId}/purchase-orders`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['purchase-orders', orgId],
      });
    },
  });
}
