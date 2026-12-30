/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  hasPermission,
  type PermissionSnapshot,
  type TaxDirection,
} from "@avuny/contracts"

import {
  getGetTaxCodeQueryKey,
  getGetTaxPolicyQueryKey,
  getListTaxClassesQueryKey,
  getListTaxCodesQueryKey,
  getListTaxGroupsQueryKey,
  getListTaxPartyProfilesQueryKey,
  getListTaxRatesQueryKey,
  getListTaxRulesQueryKey,
  useActivateTaxCode,
  useActivateTaxGroup,
  useCreateTaxClass,
  useCreateTaxCode,
  useCreateTaxGroup,
  useCreateTaxRate,
  useCreateTaxRule,
  useDeactivateTaxCode,
  useDeactivateTaxGroup,
  useDeleteTaxClass,
  useDeleteTaxCode,
  useDeleteTaxGroup,
  useDeleteTaxPartyProfile,
  useDeleteTaxRate,
  useDeleteTaxRule,
  useGetMyPermissions,
  useGetTaxCode,
  useGetTaxPolicy,
  useGetTaxRuleCoverage,
  useListTaxClasses,
  useListTaxCodes,
  useListTaxGroups,
  useListTaxPartyProfiles,
  useListTaxRates,
  useListTaxRules,
  usePreviewTaxCalculation,
  useSignOffTaxCode,
  useUpdateTaxClass,
  useUpdateTaxCode,
  useUpdateTaxGroup,
  useUpdateTaxPolicy,
  useUpdateTaxRule,
  useUpsertTaxPartyProfile,
} from "@/api"

import type {
  TaxClass,
  TaxCode,
  TaxGroup,
  TaxPartyProfile,
  TaxRate,
  TaxRule,
} from "./types"

const NO_CODES: TaxCode[] = []
const NO_RATES: TaxRate[] = []
const NO_GROUPS: TaxGroup[] = []
const NO_CLASSES: TaxClass[] = []
const NO_RULES: TaxRule[] = []
const NO_PROFILES: TaxPartyProfile[] = []

/**
 * What the signed-in user may do in the tax screens: CRUD per resource plus the
 * separate signoff permission (D-TAX-3).
 */
export function useTaxAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data

  return useMemo(() => {
    const none = {
      canRead: false,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
      canDeleteRate: false,
      canSignoff: false,
    }
    if (!snapshot) return none
    const normalized: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map((s) => ({
        effect: s.effect === "deny" ? "deny" : "allow",
        resource:
          s.resource as PermissionSnapshot["statements"][number]["resource"],
        action: s.action as PermissionSnapshot["statements"][number]["action"],
        resourceId: s.resourceId ?? "*",
      })),
    }
    return {
      canRead: hasPermission(normalized, "read:tax-code"),
      canCreate: hasPermission(normalized, "create:tax-code"),
      canUpdate: hasPermission(normalized, "update:tax-code"),
      canDelete: hasPermission(normalized, "delete:tax-code"),
      canDeleteRate: hasPermission(normalized, "delete:tax-rate"),
      canSignoff: hasPermission(normalized, "signoff:tax-code"),
    }
  }, [snapshot])
}

/* ---------------------------------- codes --------------------------------- */

export function useTaxCodes(orgId: string) {
  const query = useListTaxCodes(orgId)
  return { codes: query.data?.data.items ?? NO_CODES, query }
}

export function useTaxCodeDetails(orgId: string, codeId: string | null) {
  const query = useGetTaxCode(orgId, codeId ?? "", {
    query: { enabled: Boolean(codeId) },
  })
  return { code: query.data?.data ?? null, query }
}

export function useTaxCodeMutations(orgId: string) {
  const queryClient = useQueryClient()
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getListTaxCodesQueryKey(orgId) })
    queryClient.invalidateQueries({ queryKey: getListTaxGroupsQueryKey(orgId) })
    queryClient.invalidateQueries({ queryKey: getListTaxRulesQueryKey(orgId) })
  }
  return {
    create: useCreateTaxCode({ mutation: { onSuccess: refresh } }),
    update: useUpdateTaxCode({ mutation: { onSuccess: refresh } }),
    remove: useDeleteTaxCode({ mutation: { onSuccess: refresh } }),
    signoff: useSignOffTaxCode({ mutation: { onSuccess: refresh } }),
    activate: useActivateTaxCode({ mutation: { onSuccess: refresh } }),
    deactivate: useDeactivateTaxCode({ mutation: { onSuccess: refresh } }),
  }
}

/* ---------------------------------- rates --------------------------------- */

export function useTaxRates(orgId: string, codeId: string | null) {
  const query = useListTaxRates(orgId, codeId ?? "", {
    query: { enabled: Boolean(codeId) },
  })
  return { rates: query.data?.data.items ?? NO_RATES, query }
}

export function useTaxRateMutations(orgId: string, codeId: string | null) {
  const queryClient = useQueryClient()
  const refresh = () => {
    if (codeId) {
      queryClient.invalidateQueries({
        queryKey: getListTaxRatesQueryKey(orgId, codeId),
      })
      queryClient.invalidateQueries({
        queryKey: getGetTaxCodeQueryKey(orgId, codeId),
      })
    }
  }
  return {
    create: useCreateTaxRate({ mutation: { onSuccess: refresh } }),
    remove: useDeleteTaxRate({ mutation: { onSuccess: refresh } }),
  }
}

/* ---------------------------------- groups -------------------------------- */

export function useTaxGroups(orgId: string) {
  const query = useListTaxGroups(orgId)
  return { groups: query.data?.data.items ?? NO_GROUPS, query }
}

export function useTaxGroupMutations(orgId: string) {
  const queryClient = useQueryClient()
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getListTaxGroupsQueryKey(orgId) })
    queryClient.invalidateQueries({ queryKey: getListTaxRulesQueryKey(orgId) })
  }
  return {
    create: useCreateTaxGroup({ mutation: { onSuccess: refresh } }),
    update: useUpdateTaxGroup({ mutation: { onSuccess: refresh } }),
    remove: useDeleteTaxGroup({ mutation: { onSuccess: refresh } }),
    activate: useActivateTaxGroup({ mutation: { onSuccess: refresh } }),
    deactivate: useDeactivateTaxGroup({ mutation: { onSuccess: refresh } }),
  }
}

/* --------------------------------- classes -------------------------------- */

export function useTaxClasses(orgId: string) {
  const query = useListTaxClasses(orgId)
  return { classes: query.data?.data.items ?? NO_CLASSES, query }
}

export function useTaxClassMutations(orgId: string) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: getListTaxClassesQueryKey(orgId),
    })
  return {
    create: useCreateTaxClass({ mutation: { onSuccess: refresh } }),
    update: useUpdateTaxClass({ mutation: { onSuccess: refresh } }),
    remove: useDeleteTaxClass({ mutation: { onSuccess: refresh } }),
  }
}

/* ---------------------------------- rules --------------------------------- */

export function useTaxRules(orgId: string) {
  const query = useListTaxRules(orgId)
  return { rules: query.data?.data.items ?? NO_RULES, query }
}

/**
 * Whether the configuration can resolve anything for a direction (#1816). Server-computed, because the answer
 * depends on rows this screen does not load: every item's class, every party's class, and which codes have a
 * rate in effect.
 */
export function useTaxRuleCoverage(orgId: string, direction: TaxDirection) {
  const query = useGetTaxRuleCoverage(orgId, { direction })
  return { coverage: query.data?.data ?? null, query }
}

export function useTaxRuleMutations(orgId: string) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getListTaxRulesQueryKey(orgId) })
  return {
    create: useCreateTaxRule({ mutation: { onSuccess: refresh } }),
    update: useUpdateTaxRule({ mutation: { onSuccess: refresh } }),
    remove: useDeleteTaxRule({ mutation: { onSuccess: refresh } }),
  }
}

/* ------------------------------ party profiles ----------------------------- */

export function useTaxPartyProfiles(orgId: string) {
  const query = useListTaxPartyProfiles(orgId)
  return { profiles: query.data?.data.items ?? NO_PROFILES, query }
}

export function useTaxPartyProfileMutations(orgId: string) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: getListTaxPartyProfilesQueryKey(orgId),
    })
  return {
    upsert: useUpsertTaxPartyProfile({ mutation: { onSuccess: refresh } }),
    remove: useDeleteTaxPartyProfile({ mutation: { onSuccess: refresh } }),
  }
}

/* ---------------------------------- policy -------------------------------- */

export function useTaxPolicy(orgId: string) {
  const query = useGetTaxPolicy(orgId)
  return { policy: query.data?.data ?? null, query }
}

export function useTaxPolicyMutation(orgId: string) {
  const queryClient = useQueryClient()
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getGetTaxPolicyQueryKey(orgId) })
  return { update: useUpdateTaxPolicy({ mutation: { onSuccess: refresh } }) }
}

/* --------------------------------- calculate ------------------------------- */

export function useTaxCalculate() {
  return usePreviewTaxCalculation()
}
