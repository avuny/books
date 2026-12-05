/**
 * Vendor payment API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 * Mirrors the dashboard-module pattern: the mobile normalisers validate
 * the `{ success: true, data }` envelope the server actually sends and
 * return the payload. A value that does not parse is an error, never a
 * plausible empty list.
 *
 * Endpoints (verified against the server routes on this branch;
 * mount `/vendorPayment` in `apps/server/src/api/routes.ts`, route paths
 * in `apps/server/src/api/modules/vendor-payment/hono-routes/`):
 * - GET  /vendorPayment/organizations/{orgId}/vendor-payments?status=&partyId=
 * - GET  /vendorPayment/organizations/{orgId}/vendor-payments/{id}
 * - POST /vendorPayment/organizations/{orgId}/vendor-payments
 *
 * A recorded payment is a DRAFT: the create endpoint creates the payment
 * with status DRAFT and no journal entry; posting (which allocates the
 * money and writes the journal) is a separate server action and is never
 * called from the phone. The payment amount is the sum of its
 * allocations — every unit paid is applied to a posted bill.
 *
 * Offline: `vendor_payment` is NOT in SYNC_WRITABLE_ENTITIES
 * (`packages/contracts/src/sync/constants.ts` — only sales_order,
 * sales_invoice, customer_payment and stock_movement are writable
 * through POST /sync/mutations). There is no offline pending-payment
 * capture for vendor payments: recording a payment posts online via
 * `apiClient` and needs connectivity; the form says so. Nothing is ever
 * marked Paid/posted from the phone.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreateVendorPaymentSchema,
  VendorPaymentDtoSchema,
  VendorPaymentListResponseSchema,
  type CreateVendorPaymentInput,
  type VendorPaymentDto,
  type VendorPaymentListResponse,
  type VendorPaymentStatus,
} from '@avuny/contracts/vendor-payment';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const VendorPaymentListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: VendorPaymentListResponseSchema,
});

const VendorPaymentEnvelopeSchema = z.object({
  success: z.literal(true),
  data: VendorPaymentDtoSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeVendorPaymentList = (
  data: unknown,
): VendorPaymentListResponse =>
  VendorPaymentListEnvelopeSchema.parse(data).data;

/** Reject a malformed detail envelope rather than rendering a wrong payment. */
export const normalizeVendorPayment = (data: unknown): VendorPaymentDto =>
  VendorPaymentEnvelopeSchema.parse(data).data;

/**
 * Bills a payment can be applied to: POSTED bills with money still
 * outstanding. Exact BigInt comparison — never a float check.
 */
export function isPayableBill(bill: {
  status: string;
  outstandingAmount: string;
}): boolean {
  return bill.status === 'POSTED' && BigInt(bill.outstandingAmount) > 0n;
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

export type VendorPaymentFilters = {
  status?: VendorPaymentStatus;
  partyId?: string;
};

export const getVendorPaymentListQueryKey = (
  orgId: string,
  filters: VendorPaymentFilters = {},
) => ['vendor-payments', orgId, filters] as const;

export const getVendorPaymentQueryKey = (orgId: string, paymentId: string) =>
  ['vendor-payments', orgId, paymentId] as const;

function buildVendorPaymentListQuery(filters: VendorPaymentFilters): string {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  if (filters.partyId) query.set('partyId', filters.partyId);
  const text = query.toString();
  return text ? `?${text}` : '';
}

export function useVendorPayments(
  orgId: string,
  filters: VendorPaymentFilters = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getVendorPaymentListQueryKey(orgId, filters),
    queryFn: async () =>
      normalizeVendorPaymentList(
        await apiClient.get(
          `/vendorPayment/organizations/${orgId}/vendor-payments${buildVendorPaymentListQuery(filters)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useVendorPayment(
  orgId: string,
  paymentId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getVendorPaymentQueryKey(orgId, paymentId),
    queryFn: async () =>
      normalizeVendorPayment(
        await apiClient.get(
          `/vendorPayment/organizations/${orgId}/vendor-payments/${paymentId}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

/* --------------------------------- mutations --------------------------------- */

/**
 * Record a DRAFT vendor payment (online only, see the header note).
 * The payload is validated against the contracts schema before it is
 * sent. The server derives the payment amount as the sum of the
 * allocations; the phone never posts the payment.
 */
export function useCreateVendorPayment(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateVendorPaymentInput) => {
      const body = CreateVendorPaymentSchema.parse(input);
      return normalizeVendorPayment(
        await apiClient.post(
          `/vendorPayment/organizations/${orgId}/vendor-payments`,
          body,
        ),
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['vendor-payments', orgId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['vendor-bills', orgId],
      });
    },
  });
}
