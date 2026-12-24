/**
 * The only file in this module that knows the shape of the generated API client (@/api).
 */
import { useMemo } from "react"
import { useQueries, useQueryClient } from "@tanstack/react-query"
import {
  hasPermission,
  type PermissionSnapshot,
  type PermissionStatement,
  type VendorBillDto,
} from "@avuny/contracts"

import {
  getGetVendorBillQueryOptions,
  getListSupplierCreditNotesQueryKey,
  getListVendorBillsQueryKey,
  useCreateSupplierCreditNote,
  useDeleteSupplierCreditNote,
  useGetMyPermissions,
  useListPendingSupplierCredits,
  useListPurchaseReturns,
  useListSupplierCreditNotes,
  useListVendorBills,
  usePostSupplierCreditNote,
  useReverseSupplierCreditNote,
} from "@/api"

import type { PendingSupplierCreditDto, SupplierCreditNoteDto } from "./types"
import type { PurchaseReturnDto } from "../purchase-return-module"

const NO_NOTES: SupplierCreditNoteDto[] = []
const NO_PENDING: PendingSupplierCreditDto[] = []
const NO_RETURNS: PurchaseReturnDto[] = []
const NO_BILLS: VendorBillDto[] = []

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

export function useSupplierCreditNotes(orgId: string) {
  const query = useListSupplierCreditNotes(orgId)
  const notes = useMemo(
    () => (query.data?.data?.items ?? NO_NOTES) as SupplierCreditNoteDto[],
    [query.data]
  )
  return { notes, isLoading: query.isLoading }
}

export function usePendingSupplierCredits(orgId: string) {
  const query = useListPendingSupplierCredits(orgId)
  const items = useMemo(
    () => (query.data?.data?.items ?? NO_PENDING) as PendingSupplierCreditDto[],
    [query.data]
  )
  const total =
    (query.data?.data?.totalPendingCostAmount as string | undefined) ?? "0"
  return { items, total, isLoading: query.isLoading }
}

export function useReturnsOfReceipt(orgId: string, receiptId: string) {
  const query = useListPurchaseReturns(orgId, receiptId, {
    query: { enabled: receiptId !== "" },
  })
  return useMemo(
    () => (query.data?.data?.items ?? NO_RETURNS) as PurchaseReturnDto[],
    [query.data]
  )
}

/** Posted bills of one supplier, with their lines (the list has none), to match bill lines to returned receipt lines. */
export function usePostedBillsOfSupplier(orgId: string, partyId: string) {
  const list = useListVendorBills(orgId, undefined, {
    query: { enabled: partyId !== "" },
  })
  const heads = useMemo(
    () =>
      ((list.data?.data?.items ?? NO_BILLS) as VendorBillDto[]).filter(
        (b) => b.partyId === partyId && b.status === "POSTED"
      ),
    [list.data, partyId]
  )
  const { bills, loading } = useQueries({
    queries: heads.map((b) => getGetVendorBillQueryOptions(orgId, b.id)),
    combine: (results) => ({
      bills: results
        .map((d) => d.data?.data as VendorBillDto | undefined)
        .filter((b): b is VendorBillDto => !!b),
      loading: results.some((d) => d.isLoading),
    }),
  })
  return { bills, isLoading: list.isLoading || loading }
}

export function useSupplierCreditNoteAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot)
      return {
        canCreate: false,
        canPost: false,
        canReverse: false,
        canDelete: false,
      }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map(normalizeStatement),
    }
    return {
      canCreate: hasPermission(s, "create:supplier-credit-note"),
      canPost: hasPermission(s, "post:supplier-credit-note"),
      canReverse: hasPermission(s, "reverse:supplier-credit-note"),
      canDelete: hasPermission(s, "delete:supplier-credit-note"),
    }
  }, [snapshot])
}

/** A credit note changes bill balances and the pending credit view. */
function useInvalidate(orgId: string) {
  const qc = useQueryClient()
  return async () => {
    await Promise.all([
      qc.invalidateQueries({
        queryKey: getListSupplierCreditNotesQueryKey(orgId),
      }),
      qc.invalidateQueries({
        predicate: (q) =>
          JSON.stringify(q.queryKey).includes("supplier-credit-notes/pending"),
      }),
      qc.invalidateQueries({ queryKey: getListVendorBillsQueryKey(orgId) }),
      qc.invalidateQueries({
        predicate: (q) => JSON.stringify(q.queryKey).includes("/vendor-bills/"),
      }),
    ])
  }
}

export function useCreateNoteMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useCreateSupplierCreditNote({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function usePostNoteMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return usePostSupplierCreditNote({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function useReverseNoteMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useReverseSupplierCreditNote({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function useDeleteNoteMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useDeleteSupplierCreditNote({
    mutation: { onSuccess: () => invalidate() },
  })
}
