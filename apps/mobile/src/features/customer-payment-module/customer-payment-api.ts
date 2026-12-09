/**
 * Customer-payment API layer — the only file in this feature that
 * knows the hand-written API client (`src/api/client.ts`) and the raw
 * HTTP envelope. Mirrors
 * apps/web/src/features/customer-payment-module/customer-payment-api.ts.
 *
 * Endpoints (verified against the server routes on this branch,
 * `apps/server/src/api/modules/customer-payment/hono-routes/`):
 * - GET /organizations/{orgId}/customer-payments?status=&partyId=
 * - GET /organizations/{orgId}/customer-payments/{id}
 * - POST /organizations/{orgId}/customer-payments (creates a DRAFT)
 * - POST /organizations/{orgId}/customer-payments/{id}/post
 *
 * The list has NO pagination and NO search parameter — the server
 * returns every payment as full DTOs. Search is a client-side filter
 * in the list container.
 *
 * Recording a payment has two paths (see `lib/payment-capture.ts`):
 * online it creates a DRAFT and posts it (the server posts, never
 * the phone); offline it enqueues a `customer_payment` capture in
 * the outbox — pending only, 72h expiry, never Paid.
 */
import { useQuery } from '@tanstack/react-query';
import {
  CustomerPaymentDtoSchema,
  CustomerPaymentListResponseSchema,
  type CreateCustomerPaymentInput,
  type CustomerPaymentDto,
  type CustomerPaymentStatus,
} from '@avuny/contracts/customer-payment';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';
import { newId } from '../../lib/ids';

/* ------------------------- envelope normalisers ------------------------- */

const CustomerPaymentListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: CustomerPaymentListResponseSchema,
});

const CustomerPaymentEnvelopeSchema = z.object({
  success: z.literal(true),
  data: CustomerPaymentDtoSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeCustomerPaymentList = (data: unknown) =>
  CustomerPaymentListEnvelopeSchema.parse(data).data;

/** Reject a malformed payment envelope rather than rendering a wrong record. */
export const normalizeCustomerPayment = (data: unknown): CustomerPaymentDto =>
  CustomerPaymentEnvelopeSchema.parse(data).data;

/* ------------------------------ query keys ------------------------------ */

export const getCustomerPaymentsQueryKey = (
  orgId: string,
  status?: CustomerPaymentStatus,
  partyId?: string,
) =>
  [
    'customer-payments',
    orgId,
    { status: status ?? null, partyId: partyId ?? null },
  ] as const;

export const getCustomerPaymentQueryKey = (
  orgId: string,
  paymentId: string,
) => ['customer-payments', orgId, paymentId] as const;

/* --------------------------- query construction --------------------------- */

export function buildCustomerPaymentListQuery(
  status?: CustomerPaymentStatus,
  partyId?: string,
): string {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (partyId) params.set('partyId', partyId);
  return params.toString();
}

/**
 * Client-side search over the (unpaginated) list: payment number or
 * customer name. The server offers no search parameter, so this
 * filters what the list endpoint already returned.
 */
export function filterPaymentsBySearch(
  payments: CustomerPaymentDto[],
  search: string,
): CustomerPaymentDto[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return payments;
  return payments.filter(
    (payment) =>
      payment.number.toLowerCase().includes(needle) ||
      (payment.partyName ?? '').toLowerCase().includes(needle),
  );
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

export function useCustomerPayments(
  orgId: string,
  status?: CustomerPaymentStatus,
  partyId?: string,
  options?: { enabled?: boolean },
) {
  const query = buildCustomerPaymentListQuery(status, partyId);
  return useQuery({
    queryKey: getCustomerPaymentsQueryKey(orgId, status, partyId),
    queryFn: async () =>
      normalizeCustomerPaymentList(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/customer-payments${query ? `?${query}` : ''}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export function useCustomerPayment(
  orgId: string,
  paymentId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getCustomerPaymentQueryKey(orgId, paymentId),
    queryFn: async () =>
      normalizeCustomerPayment(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/customer-payments/${encodeURIComponent(paymentId)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

/* ------------------------- online create + post ------------------------- */

/**
 * Create a DRAFT payment online. The caller posts it separately
 * (`postCustomerPaymentOnline`) — the two calls mirror the web
 * record-payment dialog, which creates then posts.
 *
 * Idempotency: a fresh client UUIDv7 is sent as `Idempotency-Key` so
 * a retried create does not double-create on the server. NOTE — the
 * server does NOT read this header on this route today (only
 * `POST /sync/mutations` dedupes on it): the key is sent for the
 * day the route honours it, but until then a response lost after the
 * server committed still looks like a transport failure to the form.
 * Server-side dedupe on this route is still owed; do not treat the
 * header as protection yet.
 */
export async function createCustomerPaymentOnline(
  orgId: string,
  input: CreateCustomerPaymentInput,
): Promise<CustomerPaymentDto> {
  const path = `/organizations/${encodeURIComponent(orgId)}/customer-payments`;
  const raw = await apiClient.post(path, input, {
    'Idempotency-Key': newId(),
  });
  return normalizeOrApiError('POST', path, raw);
}

/**
 * A success body that fails envelope validation means the server
 * answered with something unusable — the request reached the server,
 * so this is an ApiError, never a transport failure (the offline
 * capture fallback keys off that distinction).
 */
function normalizeOrApiError(
  method: string,
  path: string,
  raw: unknown,
): CustomerPaymentDto {
  try {
    return normalizeCustomerPayment(raw);
  } catch {
    throw new ApiError(method, path, 200, { code: 'INVALID_RESPONSE' });
  }
}

/** Post a DRAFT payment online. The server books the ledger; the phone never marks anything Paid itself. */
export async function postCustomerPaymentOnline(
  orgId: string,
  paymentId: string,
): Promise<CustomerPaymentDto> {
  const path = `/organizations/${encodeURIComponent(orgId)}/customer-payments/${encodeURIComponent(paymentId)}/post`;
  const raw = await apiClient.post(path, {});
  return normalizeOrApiError('POST', path, raw);
}

export type { CustomerPaymentStatus };
