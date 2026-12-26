/**
 * The only file in this module that knows the shape of the generated API client (@/api).
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  hasPermission,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"

import {
  getGetReturnableQuantitiesQueryKey,
  getListPurchaseReturnsQueryKey,
  useCreatePurchaseReturn,
  useDeletePurchaseReturn,
  useGetMyPermissions,
  useGetReturnableQuantities,
  useListPurchaseReturns,
  usePostPurchaseReturn,
  useReversePurchaseReturn,
} from "@/api"

import type { PurchaseReturnDto, ReturnableLineDto } from "./types"

const NONE: PurchaseReturnDto[] = []
const NO_LINES: ReturnableLineDto[] = []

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

export function usePurchaseReturns(orgId: string, receiptId: string) {
  const query = useListPurchaseReturns(orgId, receiptId)
  const returns = useMemo(
    () => (query.data?.data?.items ?? NONE) as PurchaseReturnDto[],
    [query.data]
  )
  return { returns, isLoading: query.isLoading }
}

export function useReturnableLines(orgId: string, receiptId: string) {
  const query = useGetReturnableQuantities(orgId, receiptId)
  const lines = useMemo(
    () => (query.data?.data?.lines ?? NO_LINES) as ReturnableLineDto[],
    [query.data]
  )
  return { lines, isLoading: query.isLoading }
}

export function usePurchaseReturnAbilities(orgId: string) {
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
      canCreate: hasPermission(s, "create:purchase-return"),
      canPost: hasPermission(s, "post:purchase-return"),
      canReverse: hasPermission(s, "reverse:purchase-return"),
      canDelete: hasPermission(s, "delete:purchase-return"),
    }
  }, [snapshot])
}

/** A return changes receipt quantities, the returnable view and (billed lines) the pending supplier credit. */
function useInvalidate(orgId: string, receiptId: string) {
  const qc = useQueryClient()
  return async () => {
    await Promise.all([
      qc.invalidateQueries({
        queryKey: getListPurchaseReturnsQueryKey(orgId, receiptId),
      }),
      qc.invalidateQueries({
        queryKey: getGetReturnableQuantitiesQueryKey(orgId, receiptId),
      }),
      qc.invalidateQueries({
        predicate: (q) =>
          JSON.stringify(q.queryKey).includes("supplier-credit-notes"),
      }),
    ])
  }
}

export function useCreateReturnMutation(orgId: string, receiptId: string) {
  const invalidate = useInvalidate(orgId, receiptId)
  return useCreatePurchaseReturn({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function usePostReturnMutation(orgId: string, receiptId: string) {
  const invalidate = useInvalidate(orgId, receiptId)
  return usePostPurchaseReturn({ mutation: { onSuccess: () => invalidate() } })
}
export function useReverseReturnMutation(orgId: string, receiptId: string) {
  const invalidate = useInvalidate(orgId, receiptId)
  return useReversePurchaseReturn({
    mutation: { onSuccess: () => invalidate() },
  })
}
export function useDeleteReturnMutation(orgId: string, receiptId: string) {
  const invalidate = useInvalidate(orgId, receiptId)
  return useDeletePurchaseReturn({
    mutation: { onSuccess: () => invalidate() },
  })
}
