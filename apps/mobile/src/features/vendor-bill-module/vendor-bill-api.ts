/**
 * Vendor bill API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors apps/web/src/features/vendor-bill-module/vendor-bill-api.ts
 * (which uses the Orval-generated client) and the dashboard-module
 * pattern: the mobile normalisers validate the `{ success: true, data }`
 * envelope the server actually sends (see `resultToResponse` in
 * `packages/utils/src/response.ts`) and return the payload. A value that
 * does not parse is an error, never a plausible empty list.
 *
 * Endpoints (verified against the server routes on this branch;
 * mount `/vendorBill` in `apps/server/src/api/routes.ts`, route paths in
 * `apps/server/src/api/modules/vendor-bill/hono-routes/`):
 * - GET  /vendorBill/organizations/{orgId}/vendor-bills?status=&partyId=
 * - GET  /vendorBill/organizations/{orgId}/vendor-bills/{id}
 * - POST /vendorBill/organizations/{orgId}/vendor-bills/from-receipt
 *   (create from one POSTED receipt; the server prefills the bill with
 *   the receipt's unbilled accepted quantity at the receipt value)
 * - GET  /vendorPayment/organizations/{orgId}/vendor-payments?status=&partyId=
 *   (payments shown on a bill detail: the server has no
 *   payments-by-bill endpoint, so the detail lists the bill's party's
 *   payments and keeps only the ones whose allocations name this bill —
 *   exactly what web's bill-detail payments tab does with the unfiltered
 *   list, narrowed to the bill's supplier here)
 *
 * Offline: `vendor_bill` is NOT in SYNC_WRITABLE_ENTITIES
 * (`packages/contracts/src/sync/constants.ts` — only sales_order,
 * sales_invoice, customer_payment and stock_movement are writable
 * through POST /sync/mutations). Creating a bill therefore posts online
 * via `apiClient` and needs connectivity; the form says so. A created
 * bill is DRAFT — posting is a separate server action and is never
 * done from the phone.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreateVendorBillFromReceiptSchema,
  VendorBillDtoSchema,
  VendorBillListResponseSchema,
  type CreateVendorBillFromReceiptInput,
  type VendorBillDto,
  type VendorBillListResponse,
  type VendorBillStatus,
} from '@avuny/contracts/vendor-bill';
import {
  VendorPaymentListResponseSchema,
  type VendorPaymentDto,
} from '@avuny/contracts/vendor-payment';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const VendorBillListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: VendorBillListResponseSchema,
});

const VendorBillEnvelopeSchema = z.object({
  success: z.literal(true),
  data: VendorBillDtoSchema,
});

const VendorPaymentListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: VendorPaymentListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeVendorBillList = (
  data: unknown,
): VendorBillListResponse => VendorBillListEnvelopeSchema.parse(data).data;

/** Reject a malformed detail envelope rather than rendering a wrong bill. */
export const normalizeVendorBill = (data: unknown): VendorBillDto =>
  VendorBillEnvelopeSchema.parse(data).data;

/** Reject a malformed payments envelope rather than rendering wrong payments. */
export const normalizeVendorPaymentList = (data: unknown): VendorPaymentDto[] =>
  VendorPaymentListEnvelopeSchema.parse(data).data.items;

/**
 * Payments that actually paid this bill: the payment's allocations name
 * the bill. The list endpoint returns the party's payments; this keeps
 * only the ones applied to `billId`, with the allocated amount.
 */
export function paymentsForBill(
  payments: readonly VendorPaymentDto[],
  billId: string,
): { payment: VendorPaymentDto; allocatedMinor: string }[] {
  const rows: { payment: VendorPaymentDto; allocatedMinor: string }[] = [];
  for (const payment of payments) {
    for (const allocation of payment.allocations) {
      if (allocation.vendorBillId === billId) {
        rows.push({ payment, allocatedMinor: allocation.amount });
      }
    }
  }
  return rows;
}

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

export type VendorBillFilters = {
  status?: VendorBillStatus;
  partyId?: string;
};

export const getVendorBillListQueryKey = (
  orgId: string,
  filters: VendorBillFilters = {},
) => ['vendor-bills', orgId, filters] as const;

export const getVendorBillQueryKey = (orgId: string, billId: string) =>
  ['vendor-bills', orgId, billId] as const;

export const getVendorBillPaymentsQueryKey = (orgId: string, billId: string) =>
  ['vendor-bills', orgId, billId, 'payments'] as const;

function buildVendorBillListQuery(filters: VendorBillFilters): string {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  if (filters.partyId) query.set('partyId', filters.partyId);
  const text = query.toString();
  return text ? `?${text}` : '';
}

export function useVendorBills(
  orgId: string,
  filters: VendorBillFilters = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getVendorBillListQueryKey(orgId, filters),
    queryFn: async () =>
      normalizeVendorBillList(
        await apiClient.get(
          `/vendorBill/organizations/${orgId}/vendor-bills${buildVendorBillListQuery(filters)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useVendorBill(
  orgId: string,
  billId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getVendorBillQueryKey(orgId, billId),
    queryFn: async () =>
      normalizeVendorBill(
        await apiClient.get(
          `/vendorBill/organizations/${orgId}/vendor-bills/${billId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/**
 * Payments applied to one bill. Fetches the bill's supplier's payments
 * (server filter) and keeps only allocations naming this bill.
 */
export function useVendorBillPayments(
  orgId: string,
  bill: VendorBillDto | null | undefined,
  options?: { enabled?: boolean },
) {
  const partyId = bill?.partyId;
  const billId = bill?.id;
  const query = useQuery({
    queryKey: getVendorBillPaymentsQueryKey(orgId, billId ?? ''),
    queryFn: async () =>
      normalizeVendorPaymentList(
        await apiClient.get(
          `/vendorPayment/organizations/${orgId}/vendor-payments?partyId=${partyId}`,
        ),
      ),
    enabled: (options?.enabled ?? true) && Boolean(partyId && billId),
    staleTime: 60_000,
    retry: shouldRetry,
  });
  return {
    ...query,
    rows: billId ? paymentsForBill(query.data ?? [], billId) : [],
  };
}

/* --------------------------------- mutations --------------------------------- */

/**
 * Create a DRAFT bill from one POSTED receipt. Online only (see the
 * header note): vendor bills are not sync-writable. The payload is
 * validated against the contracts schema before it is sent.
 */
export function useCreateVendorBillFromReceipt(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateVendorBillFromReceiptInput) => {
      const body = CreateVendorBillFromReceiptSchema.parse(input);
      return normalizeVendorBill(
        await apiClient.post(
          `/vendorBill/organizations/${orgId}/vendor-bills/from-receipt`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['vendor-bills', orgId],
      });
    },
  });
}
