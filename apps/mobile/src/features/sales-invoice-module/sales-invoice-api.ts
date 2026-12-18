/**
 * Sales-invoice API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope. Mirrors apps/web/src/features/sales-invoice-module/
 * sales-invoice-api.ts.
 *
 * Endpoints (verified against the server routes on this branch,
 * `apps/server/src/api/modules/sales-invoice/hono-routes/`):
 * - GET /organizations/{orgId}/sales-invoices?status=&partyId=
 * - GET /organizations/{orgId}/sales-invoices/{id}
 *
 * The list has NO pagination and NO search parameter — the server
 * returns every invoice as full DTOs (`SalesInvoiceListResponseSchema`
 * is just `{ items }`). Search is a client-side filter in the list
 * container; that is a UI filter, not a server query.
 *
 * Payments on an invoice: there is no per-invoice payments endpoint.
 * The detail loads the customer's payments
 * (GET /organizations/{orgId}/customer-payments?partyId=) and keeps
 * the allocations whose `salesInvoiceId` is this invoice — real
 * allocation rows from the payment DTOs, not a second source.
 */
import { useQuery } from '@tanstack/react-query';
import {
  SalesInvoiceDtoSchema,
  SalesInvoiceListResponseSchema,
  type SalesInvoiceDto,
  type SalesInvoiceStatus,
} from '@avuny/contracts/sales-invoice';
import {
  CustomerPaymentListResponseSchema,
  type CustomerPaymentDto,
} from '@avuny/contracts/customer-payment';
import { z } from '@avuny/zod';
import { ApiError, apiClient } from '../../api/client';

/* ------------------------- envelope normalisers ------------------------- */

const SalesInvoiceListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesInvoiceListResponseSchema,
});

const SalesInvoiceEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SalesInvoiceDtoSchema,
});

const CustomerPaymentListEnvelopeSchema = z.object({
  success: z.literal(true),
  data: CustomerPaymentListResponseSchema,
});

/** Reject a malformed list envelope rather than rendering a wrong list. */
export const normalizeSalesInvoiceList = (data: unknown) =>
  SalesInvoiceListEnvelopeSchema.parse(data).data;

/** Reject a malformed invoice envelope rather than rendering a wrong record. */
export const normalizeSalesInvoice = (data: unknown): SalesInvoiceDto =>
  SalesInvoiceEnvelopeSchema.parse(data).data;

export const normalizeCustomerPaymentList = (data: unknown) =>
  CustomerPaymentListEnvelopeSchema.parse(data).data;

/* ------------------------------ query keys ------------------------------ */

export const getSalesInvoicesQueryKey = (
  orgId: string,
  status?: SalesInvoiceStatus,
  partyId?: string,
) => ['sales-invoices', orgId, { status: status ?? null, partyId: partyId ?? null }] as const;

export const getSalesInvoiceQueryKey = (orgId: string, invoiceId: string) =>
  ['sales-invoices', orgId, invoiceId] as const;

export const getInvoicePaymentsQueryKey = (orgId: string, partyId: string) =>
  ['sales-invoices', orgId, 'payments', partyId] as const;

/* --------------------------- query construction --------------------------- */

export function buildSalesInvoiceListQuery(
  status?: SalesInvoiceStatus,
  partyId?: string,
): string {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (partyId) params.set('partyId', partyId);
  return params.toString();
}

/**
 * Client-side search over the (unpaginated) list: invoice number or
 * customer name. The server offers no search parameter, so this
 * filters what the list endpoint already returned.
 */
export function filterInvoicesBySearch(
  invoices: SalesInvoiceDto[],
  search: string,
): SalesInvoiceDto[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return invoices;
  return invoices.filter(
    (invoice) =>
      invoice.number.toLowerCase().includes(needle) ||
      (invoice.customerName ?? '').toLowerCase().includes(needle),
  );
}

/** The allocations of one payment that apply to one invoice. */
export function allocationsForInvoice(
  payment: CustomerPaymentDto,
  invoiceId: string,
) {
  return payment.allocations.filter(
    (allocation) => allocation.salesInvoiceId === invoiceId,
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

export function useSalesInvoices(
  orgId: string,
  status?: SalesInvoiceStatus,
  partyId?: string,
  options?: { enabled?: boolean },
) {
  const query = buildSalesInvoiceListQuery(status, partyId);
  return useQuery({
    queryKey: getSalesInvoicesQueryKey(orgId, status, partyId),
    queryFn: async () =>
      normalizeSalesInvoiceList(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-invoices${query ? `?${query}` : ''}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export function useSalesInvoice(
  orgId: string,
  invoiceId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getSalesInvoiceQueryKey(orgId, invoiceId),
    queryFn: async () =>
      normalizeSalesInvoice(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/sales-invoices/${encodeURIComponent(invoiceId)}`,
        ),
      ),
    enabled: options?.enabled ?? true,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

/**
 * Payments applied to one invoice: the customer's payments, reduced
 * to the allocations on this invoice. A payment that spans several
 * invoices contributes only its allocation here — never its full
 * amount.
 */
export function useInvoicePayments(
  orgId: string,
  partyId: string | null,
  invoiceId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getInvoicePaymentsQueryKey(orgId, partyId ?? ''),
    queryFn: async () => {
      const list = normalizeCustomerPaymentList(
        await apiClient.get(
          `/organizations/${encodeURIComponent(orgId)}/customer-payments?partyId=${encodeURIComponent(partyId ?? '')}`,
        ),
      );
      return list.items
        .flatMap((payment) =>
          allocationsForInvoice(payment, invoiceId).map((allocation) => ({
            payment,
            allocation,
          })),
        )
        .filter((row) => row.payment.status === 'POSTED');
    },
    enabled: (options?.enabled ?? true) && partyId !== null,
    staleTime: 60_000,
    retry: noRetryOnClientError,
  });
}

export type { SalesInvoiceStatus };
