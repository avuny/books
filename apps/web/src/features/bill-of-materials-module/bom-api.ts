/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here,
 * so if a hook name or response shape differs, this is the one place to fix.
 */
import { useQueryClient } from "@tanstack/react-query"

import {
  getGetBomQueryKey,
  getListBomsQueryKey,
  useActivateBom,
  useBomAvailability as useBomAvailabilityQuery,
  useCreateBom,
  useDeactivateBom,
  useDeleteBom,
  useEstimateBom as useEstimateBomQuery,
  useGetBom,
  useGetOrganization,
  useListBoms,
  useSetBomDefault,
  useUpdateBom,
} from "@/api"

import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { currencyDigits } from "./lib"
import type { BomDto } from "./types"

const NO_BOMS: BomDto[] = []

export function useBomList(
  orgId: string,
  options: { search?: string; showInactive?: boolean } = {}
) {
  const query = useListBoms(orgId, {
    search: options.search || undefined,
    active: options.showInactive ? undefined : ("true" as const),
  })
  return {
    boms: query.data?.data?.items ?? NO_BOMS,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useBom(orgId: string, bomId: string) {
  const query = useGetBom(orgId, bomId, { query: { enabled: Boolean(bomId) } })
  return {
    bom: query.data?.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useBomEstimate(
  orgId: string,
  bomId: string,
  qty: string,
  enabled: boolean
) {
  const query = useEstimateBomQuery(
    orgId,
    bomId,
    { qty: qty || undefined },
    { query: { enabled } }
  )
  return { estimate: query.data?.data ?? null, isLoading: query.isLoading }
}

export function useBomAvailability(
  orgId: string,
  bomId: string,
  warehouseId: string
) {
  const query = useBomAvailabilityQuery(
    orgId,
    bomId,
    { warehouseId },
    { query: { enabled: Boolean(warehouseId) } }
  )
  return { availability: query.data?.data ?? null, isLoading: query.isLoading }
}

function useInvalidateBoms(orgId: string) {
  const queryClient = useQueryClient()
  return (bomId?: string) => {
    void queryClient.invalidateQueries({ queryKey: getListBomsQueryKey(orgId) })
    if (bomId) {
      void queryClient.invalidateQueries({
        queryKey: getGetBomQueryKey(orgId, bomId),
      })
    }
  }
}

export function useCreateBomMutation(orgId: string) {
  const invalidate = useInvalidateBoms(orgId)
  return useCreateBom({ mutation: { onSuccess: () => invalidate() } })
}

export function useUpdateBomMutation(orgId: string) {
  const invalidate = useInvalidateBoms(orgId)
  return useUpdateBom({ mutation: { onSuccess: (_d, v) => invalidate(v.id) } })
}

export function useActivateBomMutation(orgId: string) {
  const invalidate = useInvalidateBoms(orgId)
  return useActivateBom({
    mutation: { onSuccess: (_d, v) => invalidate(v.id) },
  })
}

export function useDeactivateBomMutation(orgId: string) {
  const invalidate = useInvalidateBoms(orgId)
  return useDeactivateBom({
    mutation: { onSuccess: (_d, v) => invalidate(v.id) },
  })
}

export function useSetBomDefaultMutation(orgId: string) {
  const invalidate = useInvalidateBoms(orgId)
  return useSetBomDefault({
    mutation: { onSuccess: (_d, v) => invalidate(v.id) },
  })
}

export function useDeleteBomMutation(orgId: string) {
  const invalidate = useInvalidateBoms(orgId)
  return useDeleteBom({ mutation: { onSuccess: () => invalidate() } })
}

export function useBomAbilities(orgId: string) {
  return useResourceAbilities(orgId, "bill-of-materials")
}

/** Decimal places of the organization's currency, for cost line amounts. */
export function useBomCurrencyDigits(orgId: string): number {
  const org = useGetOrganization(orgId)
  return currencyDigits(org.data?.data?.defaultCurrency ?? "USD")
}
