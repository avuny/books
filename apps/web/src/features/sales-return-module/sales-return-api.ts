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
  getListSalesReturnsQueryKey,
  useDeleteSalesReturn,
  useGetMyPermissions,
  useListSalesReturns,
  usePostSalesReturn,
  useReverseSalesReturn,
} from "@/api"

import type { SalesReturnDto } from "./types"

const NO_RETURNS: SalesReturnDto[] = []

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

export function useSalesReturns(orgId: string) {
  const query = useListSalesReturns(orgId)
  const returns = useMemo(
    () => (query.data?.data?.items ?? NO_RETURNS) as SalesReturnDto[],
    [query.data]
  )
  return {
    returns,
    total: query.data?.data?.total ?? 0,
    isLoading: query.isLoading,
    error: query.error,
    // #1295/#1282: a list that shows rows from a successful load and then fails to refetch has
    // to offer the retry that clears the warning, so the screen hands this to DataTable.
    refetch: query.refetch,
  }
}

export function useSalesReturnAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot)
      return {
        canPostReturn: false,
        canReverseReturn: false,
        canDeleteReturn: false,
      }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map(normalizeStatement),
    }
    return {
      canPostReturn: hasPermission(s, "post:sales-return"),
      canReverseReturn: hasPermission(s, "reverse:sales-return"),
      canDeleteReturn: hasPermission(s, "delete:sales-return"),
    }
  }, [snapshot])
}

/** Posting, reversing or deleting a return changes stock, so refresh the list. */
function useInvalidate(orgId: string) {
  const qc = useQueryClient()
  return async () => {
    await qc.invalidateQueries({ queryKey: getListSalesReturnsQueryKey(orgId) })
  }
}

export function usePostReturnMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return usePostSalesReturn({ mutation: { onSuccess: () => invalidate() } })
}
export function useReverseReturnMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useReverseSalesReturn({ mutation: { onSuccess: () => invalidate() } })
}
export function useDeleteReturnMutation(orgId: string) {
  const invalidate = useInvalidate(orgId)
  return useDeleteSalesReturn({ mutation: { onSuccess: () => invalidate() } })
}
