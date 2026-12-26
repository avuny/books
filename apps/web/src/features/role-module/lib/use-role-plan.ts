import { useMemo } from "react"

import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import { useGetMyPermissions, useListOrganizationFeatures } from "@/api"
import { toPermissionSnapshot } from "@/lib/organization-settings-permissions"

/** The entitlement the role editor is gated on, on the server and here. */
const CUSTOM_ROLES = "feature.custom_roles"

/** The feature list this hook reads is typed loosely on purpose: only key and state are used. */
type FeatureStateRow = { key: string; state: string }

export type RolePlan = {
  /** Whether this caller could read the plan at all. False means `allowed` says nothing. */
  known: boolean
  /** Whether the organization's plan includes custom roles. Only meaningful when `known`. */
  allowed: boolean
  /** This caller can read the plan and the answer has not arrived yet. */
  pending: boolean
}

/**
 * Whether the organization's plan includes custom roles (#1956).
 *
 * The server already refuses a create or an update on a plan without them
 * (`role.service.ts`, `ROLE_FEATURE_NOT_AVAILABLE`). This answers the same question before the
 * editor renders, so the answer arrives before the work does instead of after a save discards it.
 *
 * Two permissions are in play and they are independent. The feature list requires
 * `read:organization`; the roles screens require `read:role` / `create:role`. A member who may
 * create roles but may not read the organization therefore gets `known: false`, and every surface
 * treats unknown as "let the permission check decide" rather than as "no". Unknown must never hide
 * a control that works: over-hiding is silent and worse than the defect being fixed.
 */
export function useRolePlan(orgId: string): RolePlan {
  const permissions = useGetMyPermissions(orgId)

  const canReadPlan = useMemo(() => {
    const data = permissions.data?.data
    if (!data) return false
    const snapshot: PermissionSnapshot = toPermissionSnapshot(data)
    return hasPermission(snapshot, "read:organization" as never)
  }, [permissions.data])

  const features = useListOrganizationFeatures(orgId, {
    query: { enabled: canReadPlan, retry: false, staleTime: 60_000 },
  })

  return useMemo(() => {
    if (!canReadPlan) return { known: false, allowed: false, pending: false }
    // A failed read is a gap, not an answer: leave the decision to the permission check.
    if (features.isError)
      return { known: false, allowed: false, pending: false }
    if (features.data === undefined) {
      return { known: false, allowed: false, pending: true }
    }
    const list = (features.data?.data?.features ?? []) as FeatureStateRow[]
    const allowed = list.some(
      (f) => f.key === CUSTOM_ROLES && f.state === "enabled"
    )
    return { known: true, allowed, pending: false }
  }, [canReadPlan, features.isError, features.data])
}
