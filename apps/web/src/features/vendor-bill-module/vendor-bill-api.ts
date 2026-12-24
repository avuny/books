/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  hasPermission,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"

import {
  getGetVendorBillQueryKey,
  getListVendorBillsQueryKey,
  getListVendorPaymentsQueryKey,
  getListPurchaseReceiptsQueryKey,
  useCreateVendorBill,
  useCreateVendorBillFromReceipt,
  useCreateVendorPayment,
  useDeleteVendorBill,
  useDeleteVendorPayment,
  useGetApAging,
  useGetApReconciliation,
  useGetMyPermissions,
  useGetSupplierStatement,
  useGetVendorBill,
  useListParties,
  useListPurchaseOrders,
  useListPurchaseReceipts,
  useListVendorBills,
  useListVendorPayments,
  usePostVendorBill,
  usePostVendorPayment,
  useReverseVendorBill,
  useReverseVendorPayment,
  useUpdateVendorBill,
} from "@/api"

import type {
  ApAgingResponse,
  ApReconciliationResponse,
  SupplierStatementResponse,
  VendorBillDto,
  VendorPaymentDto,
} from "./types"

const NO_BILLS: VendorBillDto[] = []
const NO_PAYMENTS: VendorPaymentDto[] = []

function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionStatement {
  return {
    effect: s.effect === "deny" ? "deny" : "allow",
    resource: s.resource as PermissionStatement["resource"],
    action: s.action as PermissionStatement["action"],
    resourceId: s.resourceId ?? "*",
  }
}

export function useVendorBills(orgId: string) {
  const query = useListVendorBills(orgId)
  const bills = useMemo(
    () => (query.data?.data?.items ?? NO_BILLS) as VendorBillDto[],
    [query.data]
  )
  return { bills, isLoading: query.isLoading, error: query.error }
}

export function useVendorBill(orgId: string, id: string) {
  const query = useGetVendorBill(orgId, id)
  const bill = useMemo<VendorBillDto | null>(
    () => (query.data?.data ? (query.data.data as VendorBillDto) : null),
    [query.data]
  )
  return { bill, isLoading: query.isLoading, error: query.error }
}

export function useVendorPayments(orgId: string) {
  const query = useListVendorPayments(orgId)
  const payments = useMemo(
    () => (query.data?.data?.items ?? NO_PAYMENTS) as VendorPaymentDto[],
    [query.data]
  )
  return { payments, isLoading: query.isLoading, error: query.error }
}

export function useVendorBillAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canCreateBill: false,
        canUpdateBill: false,
        canPostBill: false,
        canReverseBill: false,
        canDeleteBill: false,
        canCreatePayment: false,
        canPostPayment: false,
        canReversePayment: false,
        canDeletePayment: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map(normalizeStatement),
    }
    return {
      canCreateBill: hasPermission(s, "create:vendor-bill"),
      canUpdateBill: hasPermission(s, "update:vendor-bill"),
      canPostBill: hasPermission(s, "post:vendor-bill"),
      canReverseBill: hasPermission(s, "reverse:vendor-bill"),
      canDeleteBill: hasPermission(s, "delete:vendor-bill"),
      canCreatePayment: hasPermission(s, "create:vendor-payment"),
      canPostPayment: hasPermission(s, "post:vendor-payment"),
      canReversePayment: hasPermission(s, "reverse:vendor-payment"),
      canDeletePayment: hasPermission(s, "delete:vendor-payment"),
    }
  }, [snapshot])
}

/** A payment moves a bill's paid and outstanding figures and its payment status, so refresh the bill list and the bill that was paid. */
function useInvalidate(orgId: string) {
  const qc = useQueryClient()
  return async (billIds?: string | string[]) => {
    const ids =
      billIds === undefined ? [] : Array.isArray(billIds) ? billIds : [billIds]
    await Promise.all([
      qc.invalidateQueries({ queryKey: getListVendorBillsQueryKey(orgId) }),
      qc.invalidateQueries({ queryKey: getListVendorPaymentsQueryKey(orgId) }),
      qc.invalidateQueries({
        queryKey: getListPurchaseReceiptsQueryKey(orgId),
      }),
      // #1651: a payment moves the bill's paid and outstanding figures and its payment status, so the
      // bill detail has to be refetched by id as well. Invalidating only the lists left an open bill
      // detail rendering the figures it fetched on mount - Unpaid / 0.00 after a payment that landed -
      // and the app-wide staleTime of 30s meant revisiting the page did not refetch either.
      ...ids.map((billId) =>
        qc.invalidateQueries({
          queryKey: getGetVendorBillQueryKey(orgId, billId),
        })
      ),
    ])
  }
}

/**
 * The same invalidation, for the screens that only learn which bills a payment touched after the
 * action succeeds (the payment list reads them from the payment's allocations).
 */
export function useInvalidateVendorBills(orgId: string) {
  return useInvalidate(orgId)
}

export function useCreateBillFromReceiptMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useCreateVendorBillFromReceipt({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function usePostBillMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return usePostVendorBill({
    mutation: { onSuccess: (_r, v) => invalidate(v.id) },
  })
}
export function useReverseBillMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useReverseVendorBill({
    mutation: { onSuccess: (_r, v) => invalidate(v.id) },
  })
}
export function useUpdateBillMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useUpdateVendorBill({
    mutation: { onSuccess: (_r, v) => invalidate(v.id) },
  })
}
export function useDeleteBillMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useDeleteVendorBill({ mutation: { onSuccess: () => invalidate() } })
}
// The payment mutations take the bill they affect, so the bill detail on screen is refetched with the
// rest (#1651). The payment list does not know a bill up front and invalidates from the payment's
// allocations through useInvalidateVendorBills once the action succeeds.
export function useCreatePaymentMutation(orgId: string, billId?: string) {
  const invalidate = useInvalidate(orgId)
  return useCreateVendorPayment({
    mutation: { onSuccess: () => invalidate(billId) },
  })
}
export function usePostPaymentMutation(orgId: string, billId?: string) {
  const invalidate = useInvalidate(orgId)
  return usePostVendorPayment({
    mutation: { onSuccess: () => invalidate(billId) },
  })
}
export function useReversePaymentMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useReverseVendorPayment({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function useDeletePaymentMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useDeleteVendorPayment({ mutation: { onSuccess: () => invalidate() } })
}

export function useApAging(orgId: string) {
  const query = useGetApAging(orgId)
  const aging = (query.data?.data ?? null) as ApAgingResponse | null
  return { aging, isLoading: query.isLoading, error: query.error }
}

export function useApReconciliation(orgId: string) {
  const query = useGetApReconciliation(orgId)
  const reconciliation = (query.data?.data ??
    null) as ApReconciliationResponse | null
  return { reconciliation, isLoading: query.isLoading, error: query.error }
}

export function useSupplierStatement(
  orgId: string,
  params: { partyId: string; from?: string; to?: string } | null
) {
  const query = useGetSupplierStatement(
    orgId,
    {
      partyId: params?.partyId ?? "",
      from: params?.from || undefined,
      to: params?.to || undefined,
    },
    { query: { enabled: Boolean(params) } }
  )
  const statement = (query.data?.data ??
    null) as SupplierStatementResponse | null
  return {
    statement,
    isLoading: query.isLoading && Boolean(params),
    error: query.error,
  }
}

/** A supplier, as the picker needs it. */
export type SupplierOption = { id: string; displayName: string }
/** A purchase order of that supplier. */
export type OrderOption = { id: string; number: string }
/** A posted receipt of that order, with the lines a bill may invoice. */
export type ReceiptOption = {
  id: string
  number: string
  currency: string
  lines: {
    id: string
    itemName?: string | null
    unitSymbol?: string | null
    acceptedQty: string
    receiptValue: string
  }[]
}

/** Creating a standalone bill changes the list and, once posted, the supplier statement. */
export function useCreateBillMutation(orgId: string) {
  const qc = useQueryClient()
  return useCreateVendorBill({
    mutation: {
      onSuccess: async () => {
        await qc.invalidateQueries({
          queryKey: getListVendorBillsQueryKey(orgId),
        })
      },
    },
  })
}

export function useVendorSuppliers(orgId: string, search: string) {
  const query = useListParties(orgId, {
    role: "VENDOR",
    pageSize: 50,
    ...(search.trim() ? { search: search.trim() } : {}),
  })
  const suppliers = useMemo<SupplierOption[]>(
    () =>
      (
        (query.data?.data?.items ?? []) as { id: string; displayName: string }[]
      ).map((p) => ({ id: p.id, displayName: p.displayName })),
    [query.data]
  )
  return { suppliers, isLoading: query.isLoading }
}

export function useSupplierOrders(orgId: string, partyId: string | null) {
  const query = useListPurchaseOrders(
    orgId,
    { partyId: partyId ?? undefined, pageSize: 50 },
    { query: { enabled: Boolean(partyId) } }
  )
  const orders = useMemo<OrderOption[]>(
    () =>
      ((query.data?.data?.items ?? []) as { id: string; number: string }[]).map(
        (o) => ({ id: o.id, number: o.number })
      ),
    [query.data]
  )
  return { orders, isLoading: query.isLoading }
}

/**
 * Only posted receipts can be billed. The list is per purchase order, which is the only shape the API has, so the
 * form asks for the supplier's order first rather than pretending it can search every receipt.
 */
export function useOrderReceipts(orgId: string, orderId: string | null) {
  const query = useListPurchaseReceipts(orgId, orderId ?? "", {
    query: { enabled: Boolean(orderId) },
  })
  const receipts = useMemo<ReceiptOption[]>(
    () =>
      (
        (query.data?.data?.items ?? []) as {
          id: string
          number: string
          currency: string
          status: string
          lines: {
            id: string
            itemName?: string | null
            unitSymbol?: string | null
            acceptedQty: string
            receiptValue: string
          }[]
        }[]
      )
        .filter((r) => r.status === "POSTED")
        .map((r) => ({
          id: r.id,
          number: r.number,
          currency: r.currency,
          lines: r.lines,
        })),
    [query.data]
  )
  return { receipts, isLoading: query.isLoading }
}
