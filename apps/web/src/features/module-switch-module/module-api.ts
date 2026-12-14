/**
 * The only file in this module that knows the generated API client (@/api).
 * It returns plain values and hides the response envelope.
 */
import { useQueryClient } from "@tanstack/react-query"

import {
  getListOrganizationModulesQueryKey,
  useListOrganizationModules,
  useSetOrganizationModule,
} from "@/api"

export type ModuleState =
  | "enabled"
  | "off"
  | "locked"
  | "frozen"
  | "blocked_by_dependency"
  | "winding_down"

export interface ModuleView {
  key: string
  state: ModuleState
  entitled: boolean
  switchedOn: boolean
  switchable: boolean
  dependsOn: string[]
}

/** Why a switch was refused, as data the page can explain. */
export interface ModuleRefusal {
  code: string
  /** The dependency to enable first, or the enabled dependent to switch off first. */
  module?: string
  /**
   * Why the module itself said no (#979), one sentence per fact it reported. Only a
   * `MODULE_IN_USE` refusal carries these; the page shows them beside the switch rather than
   * swallowing the answer.
   */
  blockers?: { code: string; message: string }[]
}

export function useModuleData(orgId: string) {
  const q = useListOrganizationModules(orgId)
  return {
    isLoading: q.isLoading,
    isError: q.isError,
    modules: (q.data?.data?.modules ?? []) as ModuleView[],
  }
}

export function useModuleActions(orgId: string) {
  const qc = useQueryClient()
  const mutation = useSetOrganizationModule({
    mutation: {
      onSuccess: () =>
        qc.invalidateQueries({
          queryKey: getListOrganizationModulesQueryKey(orgId),
        }),
    },
  })
  return {
    pending: mutation.isPending,
    /** Resolves with null when switched, or the refusal when the server said no. */
    async setEnabled(
      key: string,
      enabled: boolean
    ): Promise<ModuleRefusal | null> {
      try {
        await mutation.mutateAsync({ orgId, key, data: { enabled } })
        return null
      } catch (err) {
        const body = (
          err as {
            response?: {
              data?: {
                code?: string
                module?: string
                blockers?: { code: string; message: string }[]
              }
            }
          }
        ).response?.data
        if (!body?.code) throw err
        return {
          code: body.code,
          module: body.module,
          blockers: body.blockers,
        }
      }
    },
  }
}
