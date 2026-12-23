/**
 * The one employee picker source for every module (#1478): the
 * cursor-paginated employee options endpoint (option id = employee id)
 * through the shared cursor pager — debounced search, nothing fetched
 * until the list is first opened. Admin forms that choose an employee
 * (performance, leave, expenses, onboarding, the manager picker) all consume this;
 * do not copy the pager per module. Self-service forms never use it:
 * their actor comes from `/me`.
 */
import type { OptionListResponse } from "@avuny/contracts"
import type { AsyncOptionsSource } from "@workspace/ui/blocks/form"

import { employeeOptions, getEmployeeOptionsQueryKey } from "@/api"

import { useCursorOptions } from "./use-cursor-options.js"

export function useEmployeeOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getEmployeeOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await employeeOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
    enabled: Boolean(orgId),
  })
}
