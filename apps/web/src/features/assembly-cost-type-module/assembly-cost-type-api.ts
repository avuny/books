/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here,
 * so if a hook name or response shape differs, this is the one place to fix.
 */
import { useQueryClient } from "@tanstack/react-query"

import {
  getGetAssemblyCostTypeQueryKey,
  getListAssemblyCostTypesQueryKey,
  useCreateAssemblyCostType,
  useDeleteAssemblyCostType,
  useGetAssemblyCostType,
  useGetOrganization,
  useListAccounts,
  useListAssemblyCostTypes,
  useUpdateAssemblyCostType,
} from "@/api"

import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import { currencyDigits } from "./lib"
import type { AssemblyCostTypeDto } from "./types"

const NO_COST_TYPES: AssemblyCostTypeDto[] = []

export function useAssemblyCostTypeList(
  orgId: string,
  options: { search?: string; includeInactive?: boolean } = {}
) {
  const query = useListAssemblyCostTypes(orgId, {
    search: options.search || undefined,
    includeInactive: options.includeInactive ? ("true" as const) : undefined,
  })
  return {
    costTypes: query.data?.data?.items ?? NO_COST_TYPES,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useAssemblyCostType(orgId: string, costTypeId: string) {
  const query = useGetAssemblyCostType(orgId, costTypeId)
  return {
    costType: query.data?.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
  }
}

function useInvalidateCostTypes(orgId: string) {
  const queryClient = useQueryClient()
  return (costTypeId?: string) => {
    void queryClient.invalidateQueries({
      queryKey: getListAssemblyCostTypesQueryKey(orgId),
    })
    if (costTypeId) {
      void queryClient.invalidateQueries({
        queryKey: getGetAssemblyCostTypeQueryKey(orgId, costTypeId),
      })
    }
  }
}

export function useCreateAssemblyCostTypeMutation(orgId: string) {
  const invalidate = useInvalidateCostTypes(orgId)
  return useCreateAssemblyCostType({
    mutation: { onSuccess: () => invalidate() },
  })
}

export function useUpdateAssemblyCostTypeMutation(orgId: string) {
  const invalidate = useInvalidateCostTypes(orgId)
  return useUpdateAssemblyCostType({
    mutation: { onSuccess: (_data, variables) => invalidate(variables.id) },
  })
}

export function useDeleteAssemblyCostTypeMutation(orgId: string) {
  const invalidate = useInvalidateCostTypes(orgId)
  return useDeleteAssemblyCostType({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** Active, postable expense accounts of the organization, as picker options (code then name). */
export function useAssemblyCostTypeExpenseAccounts(orgId: string) {
  const query = useListAccounts(orgId, {
    type: "EXPENSE" as const,
    isActive: "true" as const,
    postableOnly: "true" as const,
    pageSize: 200,
  })
  const accounts = query.data?.data?.items ?? []
  return {
    options: accounts.map((a) => ({
      value: a.id,
      label: `${a.code} ${a.name}`,
    })),
    isLoading: query.isLoading,
    error: query.error,
  }
}

export function useAssemblyCostTypeAbilities(orgId: string) {
  return useResourceAbilities(orgId, "assembly-cost-type")
}

/** Decimal places of the organization's currency, for rate inputs and display. */
export function useAssemblyCostTypeCurrencyDigits(orgId: string): number {
  const org = useGetOrganization(orgId)
  return currencyDigits(org.data?.data?.defaultCurrency ?? "USD")
}
