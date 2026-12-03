/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here,
 * so if a hook name or response shape differs, this is the one place to fix.
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import {
  getGetAssemblyOrderQueryKey,
  getListAssemblyOrdersQueryKey,
  getTraceAssemblyOrderQueryKey,
  useCancelAssemblyOrder,
  useCreateAssemblyOrder,
  useDeleteAssemblyOrder,
  useGetAssemblyOrder,
  useGetMyPermissions,
  useGetOrganization,
  useListAssemblyCostTypes,
  useListAssemblyOrders,
  useListBoms,
  useListWarehouseLocations,
  useListWarehouses,
  usePostAssemblyOrder,
  usePreviewAssemblyOrder,
  useReverseAssemblyOrder,
  useTraceAssemblyOrder,
  useUpdateAssemblyOrder,
} from "@/api"

import { currencyDigits } from "./lib"
import type { AssemblyOrderListRow } from "./types"

const NO_ORDERS: AssemblyOrderListRow[] = []

export type AssemblyOrderListFilters = {
  search?: string
  status?: string
  from?: string
  to?: string
}

export function useAssemblyOrderList(
  orgId: string,
  filters: AssemblyOrderListFilters = {}
) {
  const query = useListAssemblyOrders(orgId, {
    search: filters.search || undefined,
    status: filters.status || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
  } as Parameters<typeof useListAssemblyOrders>[1])
  return {
    orders: query.data?.data?.items ?? NO_ORDERS,
    total: query.data?.data?.total ?? 0,
    isLoading: query.isLoading,
    error: query.error,
  }
}

export function useAssemblyOrder(orgId: string, orderId: string) {
  const query = useGetAssemblyOrder(orgId, orderId, {
    query: { enabled: Boolean(orderId) },
  })
  return {
    order: query.data?.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useAssemblyOrderTrace(orgId: string, orderId: string, enabled: boolean) {
  const query = useTraceAssemblyOrder(orgId, orderId, {
    query: { enabled },
  })
  return { trace: query.data?.data ?? null, isLoading: query.isLoading }
}

export function useAssemblyOrderPreview(
  orgId: string,
  input: unknown,
  enabled: boolean
) {
  const query = usePreviewAssemblyOrder(orgId, input as never, {
    query: { enabled },
  })
  return { preview: query.data?.data ?? null, isLoading: query.isLoading }
}

function useInvalidateOrders(orgId: string) {
  const queryClient = useQueryClient()
  return (orderId?: string) => {
    void queryClient.invalidateQueries({
      queryKey: getListAssemblyOrdersQueryKey(orgId),
    })
    if (orderId) {
      void queryClient.invalidateQueries({
        queryKey: getGetAssemblyOrderQueryKey(orgId, orderId),
      })
    }
  }
}

export function useCreateAssemblyOrderMutation(orgId: string) {
  const invalidate = useInvalidateOrders(orgId)
  return useCreateAssemblyOrder({ mutation: { onSuccess: () => invalidate() } })
}

export function useUpdateAssemblyOrderMutation(orgId: string) {
  const invalidate = useInvalidateOrders(orgId)
  return useUpdateAssemblyOrder({
    mutation: { onSuccess: (_data, variables) => invalidate(variables.id) },
  })
}

export function usePostAssemblyOrderMutation(orgId: string) {
  const invalidate = useInvalidateOrders(orgId)
  return usePostAssemblyOrder({
    mutation: { onSuccess: (_data, variables) => invalidate(variables.id) },
  })
}

export function useReverseAssemblyOrderMutation(orgId: string) {
  const invalidate = useInvalidateOrders(orgId)
  return useReverseAssemblyOrder({
    mutation: { onSuccess: (_data, variables) => invalidate(variables.id) },
  })
}

export function useCancelAssemblyOrderMutation(orgId: string) {
  const invalidate = useInvalidateOrders(orgId)
  return useCancelAssemblyOrder({
    mutation: { onSuccess: (_data, variables) => invalidate(variables.id) },
  })
}

export function useDeleteAssemblyOrderMutation(orgId: string) {
  const invalidate = useInvalidateOrders(orgId)
  return useDeleteAssemblyOrder({ mutation: { onSuccess: () => invalidate() } })
}

const NO_ABILITY = {
  canRead: false,
  canCreate: false,
  canUpdate: false,
  canDelete: false,
  canPost: false,
  canReverse: false,
  canCancel: false,
}

/**
 * What the signed-in user may do with an assembly order, including the workflow actions
 * (post, reverse, cancel) that useResourceAbilities does not cover.
 */
export function useAssemblyOrderAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data

  return useMemo(() => {
    if (!snapshot) return NO_ABILITY
    const permissions: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map((statement: any) => ({
        effect: statement.effect === "deny" ? "deny" : "allow",
        resource: statement.resource,
        action: statement.action,
        resourceId: statement.resourceId ?? "*",
      })),
    }
    const can = (key: string) => hasPermission(permissions, key as never)
    return {
      canRead: can("read:assembly-order"),
      canCreate: can("create:assembly-order"),
      canUpdate: can("update:assembly-order"),
      canDelete: can("delete:assembly-order"),
      canPost: can("post:assembly-order"),
      canReverse: can("reverse:assembly-order"),
      canCancel: can("cancel:assembly-order"),
    }
  }, [snapshot])
}

/** Decimal places of the organization's currency, for cost display. */
export function useAssemblyOrderCurrencyDigits(orgId: string): number {
  const org = useGetOrganization(orgId)
  return currencyDigits(org.data?.data?.defaultCurrency ?? "USD")
}

/** A warehouse the form may pick from; inactive ones are never offered. */
export type AssemblyOrderOption = { id: string; name: string }

export function useAssemblyOrderWarehouseOptions(orgId: string): AssemblyOrderOption[] {
  const query = useListWarehouses(orgId, { pageSize: 100 })
  return useMemo(
    () => (query.data?.data?.items ?? []).filter((w) => w.isActive).map((w) => ({ id: w.id, name: w.name })),
    [query.data]
  )
}

/** Stockable locations of the chosen warehouse, for both the output and the component rows. */
export function useAssemblyOrderLocationOptions(orgId: string, warehouseId: string): AssemblyOrderOption[] {
  const query = useListWarehouseLocations(orgId, {
    warehouseId: warehouseId || undefined,
    isStockable: "true" as never,
    pageSize: 100,
  })
  return useMemo(
    () => (query.data?.data?.items ?? []).map((l) => ({ id: l.id, name: l.name })),
    [query.data]
  )
}

/** Active additional-cost types, the only ones a new cost line may name. */
export function useAssemblyOrderCostTypeOptions(orgId: string): AssemblyOrderOption[] {
  const query = useListAssemblyCostTypes(orgId, {})
  return useMemo(
    () => (query.data?.data?.items ?? []).filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.name })),
    [query.data]
  )
}

/** Active bills of materials for the produced item, labelled the way the picker shows them. */
export function useAssemblyOrderBomOptions(orgId: string, outputItemId: string) {
  const query = useListBoms(orgId, { outputItemId: outputItemId || undefined, active: "true" as never })
  return useMemo(
    () => (query.data?.data?.items ?? []).map((b) => ({ id: b.id, label: `${b.code} · ${b.name}` })),
    [query.data]
  )
}

/** Dry-run of the order: what it would consume, what it would cost, what is short. */
export function usePreviewAssemblyOrderMutation(orgId: string) {
  return usePreviewAssemblyOrder()
}

/** Re-reads one order and its batch trace after a workflow action (post, reverse, cancel). */
export function useRefreshAssemblyOrder(orgId: string, orderId: string) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: getGetAssemblyOrderQueryKey(orgId, orderId) })
    void queryClient.invalidateQueries({ queryKey: getTraceAssemblyOrderQueryKey(orgId, orderId) })
  }
}

/** Orders that produced (or will produce) one item, for the item detail panel. */
export function useItemAssemblyOrders(orgId: string, itemId: string, enabled: boolean) {
  const query = useListAssemblyOrders(orgId, { outputItemId: itemId, limit: "10" }, { query: { enabled } })
  return query.data?.data?.items ?? NO_ORDERS
}
