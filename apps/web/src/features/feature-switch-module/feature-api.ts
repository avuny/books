/**
 * The only file in this module that knows the generated API client (@/api).
 * It returns plain values and hides the response envelope.
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"

import {
  getListOrganizationFeaturesQueryKey,
  useGetMyPermissions,
  useListOrganizationFeatures,
  useSetOrganizationFeature,
} from "@/api"
import {
  canUpdateOrganizationSettings,
  toPermissionSnapshot,
} from "@/lib/organization-settings-permissions"

export type FeatureState = "enabled" | "off" | "locked" | "frozen"

export interface FeatureView {
  key: string
  state: FeatureState
}

export interface FeatureBlocker {
  code: string
  count?: number
  reason?: string
  dependents?: string[]
}

/** Why a switch was refused, as data the page can explain. */
export interface FeatureRefusal {
  code: string
  blockers: FeatureBlocker[]
  missing: string[]
}

export function useFeatureData(orgId: string) {
  const q = useListOrganizationFeatures(orgId)
  return {
    isLoading: q.isLoading,
    isError: q.isError,
    features: (q.data?.data?.features ?? []) as FeatureView[],
  }
}

/**
 * Whether this caller may change a feature switch (#1630). Presentation only: `PUT
 * /organizations/{orgId}/features/{key}` requires `update:organization` and refuses the write whatever
 * this returns. `resolved` stays false while the snapshot loads, so the screen can say "not yours"
 * only when it knows that.
 */
export function useFeatureAbilities(orgId: string) {
  const q = useGetMyPermissions(orgId)
  const data = q.data?.data
  return useMemo(
    () => ({
      resolved: data !== undefined,
      canUpdate: data
        ? canUpdateOrganizationSettings(toPermissionSnapshot(data))
        : false,
    }),
    [data]
  )
}

export function useFeatureActions(orgId: string) {
  const qc = useQueryClient()
  const mutation = useSetOrganizationFeature({
    mutation: {
      onSuccess: () =>
        qc.invalidateQueries({
          queryKey: getListOrganizationFeaturesQueryKey(orgId),
        }),
    },
  })
  return {
    pending: mutation.isPending,
    /** Resolves with null when switched, or the refusal when the server said no. */
    async setEnabled(
      key: string,
      enabled: boolean
    ): Promise<FeatureRefusal | null> {
      try {
        await mutation.mutateAsync({ orgId, key, data: { enabled } })
        return null
      } catch (err) {
        const body = (
          err as {
            response?: {
              data?: {
                code?: string
                blockers?: FeatureBlocker[]
                missing?: string[]
              }
            }
          }
        ).response?.data
        if (!body?.code) throw err
        return {
          code: body.code,
          blockers: body.blockers ?? [],
          missing: body.missing ?? [],
        }
      }
    },
  }
}

/**
 * Whether a feature is on for this organization. Quiet while loading and on error: a feature
 * counts as off until the answer arrives, so a picker never flashes for an organization without it.
 * The cache is shared with the Settings > Features page.
 */
export function useFeatureEnabled(orgId: string, feature: string): boolean {
  const q = useListOrganizationFeatures(orgId, {
    query: { retry: false, staleTime: 60_000 },
  })
  const key = feature.startsWith("feature.") ? feature : `feature.${feature}`
  const list = (q.data?.data?.features ?? []) as FeatureView[]
  return list.some((f) => f.key === key && f.state === "enabled")
}
