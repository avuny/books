/**
 * Sales-order API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors apps/web/src/features/sales-order-module/
 * sales-order-api.ts.
 *
 * Endpoints (verified against the server routes on this branch,
 * `apps/server/src/api/modules/sales-order/hono-routes/`):
 * - GET /organizations/{orgId}/sales-orders?page=&pageSize=&search=&status=&partyId=
 * - GET /organizations/{orgId}/sales-orders/{id}
 * - GET /organizations/{orgId}/sales-orders/number-preview
 *
 * Creates do NOT POST here: sales orders are sync-writable, so a
 * create enqueues a `sales_order` mutation in the local outbox
 * (`enqueueSalesOrderCreate` in `lib/sales-order-sync.ts` — kept
 * separate because the outbox chain pulls in expo-sqlite, which
 * cannot load under vitest) and the server replays it as a real
 * DRAFT row via POST /sync/mutations. Never post money from a form.
 *
 * Picker endpoints (verified, same branch):
 * - GET /organizations/{orgId}/party-options?role=CUSTOMER (party-module)
 * - GET /organizations/{orgId}/item-options (OptionListResponse)
 * - GET /organizations/{orgId}/items/{itemId} (ItemDto — base unit + selling price)
 * - GET /organizations/{orgId}/warehouse-options (OptionListResponse)
 * - GET /organizations/{orgId}/warehouses/{warehouseId}/location-tree
 * - GET /organizations/{orgId}/payment-terms
 */
import { useQuery } from '@tanstack/react-query';
import {
  SalesOrderDtoSchema,
  SalesOrderNumberPreviewDtoSchema,
  SalesOrderOffsetListResponseSchema,
  type SalesOrderDto,
  type SalesOrderOffsetListQuery,
  type SalesOrderStatus,
} from '@avuny/contracts/sales-order';
import {
  ItemDtoSchema,
  type ItemDto,
} from '@avuny/contracts/item';
import {
  OptionListResponseSchema,
  type OptionListResponse,
} from '@avuny/contracts/common';
import {
  PaymentTermListResponseSchema,
  type PaymentTermListResponse,
} from '@avuny/contracts/payment-term';
import {
  WarehouseLocationTreeResponseSchema,
  type WarehouseLocationTreeResponse,
} from '@avuny/contracts/warehouse-location';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const SalesOrderListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesOrderOffsetListResponseSchema,
});

const SalesOrderEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesOrderDtoSchema,
});

const NumberPreviewEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesOrderNumberPreviewDtoSchema,
});

const ItemEnvelopeSchema = z.object({
  success: z.literal(true),
  data: ItemDtoSchema,
});

const OptionsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: OptionListResponseSchema,
});

const LocationTreeEnvelopeSchema = z.object({
  success: z.literal(true),
  data: WarehouseLocationTreeResponseSchema,
});

const PaymentTermsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: PaymentTermListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeSalesOrderList = (data: unknown) =>
  SalesOrderListEnvelopeSchema.parse(data).data;

/** Reject a malformed order envelope rather than rendering a wrong record. */
export const normalizeSalesOrder = (data: unknown): SalesOrderDto =>
  SalesOrderEnvelopeSchema.parse(data).data;

export const normalizeNumberPreview = (data: unknown) =>
  NumberPreviewEnvelopeSchema.parse(data).data;

export const normalizeItem = (data: unknown): ItemDto =>
  ItemEnvelopeSchema.parse(data).data;

export const normalizeOptions = (data: unknown): OptionListResponse =>
  OptionsEnvelopeSchema.parse(data).data;

export const normalizeLocationTree = (
  data: unknown,
): WarehouseLocationTreeResponse =>
  LocationTreeEnvelopeSchema.parse(data).data;

export const normalizePaymentTerms = (
  data: unknown,
): PaymentTermListResponse => PaymentTermsEnvelopeSchema.parse(data).data;

/* ------------------------------ query keys ------------------------------ */

export const getSalesOrdersQueryKey = (
  orgId: string,
  query: SalesOrderOffsetListQuery,
) => ['sales-orders', orgId, query] as const;

export const getSalesOrderQueryKey = (orgId: string, orderId: string) =>
  ['sales-orders', orgId, orderId] as const;

export const getSalesOrderNumberPreviewQueryKey = (orgId: string) =>
  ['sales-orders', orgId, 'number-preview'] as const;

export const getItemOptionsQueryKey = (orgId: string, search: string) =>
  ['item-options', orgId, search] as const;

export const getItemQueryKey = (orgId: string, itemId: string) =>
  ['items', orgId, itemId] as const;

export const getWarehouseOptionsQueryKey = (orgId: string) =>
  ['warehouse-options', orgId] as const;

export const getLocationTreeQueryKey = (orgId: string, warehouseId: string) =>
  ['location-tree', orgId, warehouseId] as const;

export const getPaymentTermsQueryKey = (orgId: string) =>
  ['payment-terms', orgId] as const;

/* --------------------------- query construction --------------------------- */

export function buildSalesOrderListQuery(
  query: SalesOrderOffsetListQuery,
): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) params.set('search', query.search);
  if (query.status) params.set('status', query.status);
  if (query.partyId) params.set('partyId', query.partyId);
  if (query.fromDate) params.set('fromDate', query.fromDate);
  if (query.toDate) params.set('toDate', query.toDate);
  return params.toString();
}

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

export function useSalesOrders(
  orgId: string,
  query: SalesOrderOffsetListQuery,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getSalesOrdersQueryKey(orgId, query),
    queryFn: async () =>
      normalizeSalesOrderList(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-orders?${buildSalesOrderListQuery(query)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export function useSalesOrder(
  orgId: string,
  orderId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getSalesOrderQueryKey(orgId, orderId),
    queryFn: async () =>
      normalizeSalesOrder(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-orders/${encodeURIComponent(orderId)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

/**
 * Advisory next number + org-local today + org currency. The currency
 * is what the create form's money inputs convert with; the number is
 * advisory only — the server allocates the authoritative number.
 */
export function useSalesOrderNumberPreview(
  orgId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getSalesOrderNumberPreviewQueryKey(orgId),
    queryFn: async () =>
      normalizeNumberPreview(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-orders/number-preview`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export function useItemOptions(
  orgId: string,
  search: string,
  options?: { enabled?: boolean },
) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  const query = params.toString();
  return useQuery({
    queryKey: getItemOptionsQueryKey(orgId, search),
    queryFn: async () =>
      normalizeOptions(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/item-options${query ? `?${query}` : ''}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

/** One item, validated: the line form needs its base unit + selling price. */
export function useItem(
  orgId: string,
  itemId: string | null,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getItemQueryKey(orgId, itemId ?? ''),
    queryFn: async () =>
      normalizeItem(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/items/${encodeURIComponent(itemId ?? '')}`,
        ),
      ),
    enabled: (options?.enabled ?? true) && itemId !== null,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

/**
 * Imperative item fetch for the create form's line picker: picking
 * an item fills the line's base unit and default price. Same
 * validation as the hook; the form calls it from the select handler,
 * not from render.
 */
export async function fetchItemDetail(
  orgId: string,
  itemId: string,
): Promise<ItemDto> {
  return normalizeItem(
    await apiClient.get(
      `/organizations/${encodeURIComponent(orgId)}/items/${encodeURIComponent(itemId)}`,
    ),
  );
}

export function useWarehouseOptions(
  orgId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getWarehouseOptionsQueryKey(orgId),
    queryFn: async () =>
      normalizeOptions(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/warehouse-options`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
  });
}

/** Stockable, active locations of one warehouse, for the line form. */
export function useLocationTree(
  orgId: string,
  warehouseId: string | null,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getLocationTreeQueryKey(orgId, warehouseId ?? ''),
    queryFn: async () =>
      normalizeLocationTree(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/warehouses/${encodeURIComponent(warehouseId ?? '')}/location-tree`,
        ),
      ),
    enabled: (options?.enabled ?? true) && warehouseId !== null,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export function usePaymentTerms(
  orgId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getPaymentTermsQueryKey(orgId),
    queryFn: async () =>
      normalizePaymentTerms(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/payment-terms`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export type { SalesOrderStatus };
