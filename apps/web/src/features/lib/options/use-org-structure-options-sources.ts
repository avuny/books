/**
 * The one department / position / branch picker source for every module
 * (#2046): each `*-options` endpoint through the shared cursor pager —
 * debounced search, cursor pagination, nothing fetched until the list is
 * first opened. The org-structure module's own pickers (parent department,
 * position grade, department head) and the employee form's three id fields
 * all consume these; do not copy the pager per module.
 *
 * The name hooks beside them resolve an id that is already stored (an
 * employee's department, position or branch) to its display name from the
 * first options page, so an edit form shows the name instead of a raw uuid
 * before anyone opens the list.
 */
import { useCallback, useMemo } from "react"
import { keepPreviousData } from "@tanstack/react-query"
import type { OptionListResponse } from "@avuny/contracts"
import { ORG_STRUCTURE_OPTION_MAX_LIMIT } from "@avuny/contracts/org-structure"
import type { AsyncOptionsSource } from "@workspace/ui/blocks/form"

import {
  branchOptions,
  departmentOptions,
  getBranchOptionsQueryKey,
  getDepartmentOptionsQueryKey,
  getPositionOptionsQueryKey,
  positionOptions,
  useBranchOptions,
  useDepartmentOptions,
  usePositionOptions,
} from "@/api"

import { useCursorOptions } from "./use-cursor-options.js"

export function useDepartmentOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getDepartmentOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await departmentOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
    enabled: Boolean(orgId),
  })
}

export function usePositionOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getPositionOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await positionOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
    enabled: Boolean(orgId),
  })
}

export function useBranchOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getBranchOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await branchOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
    enabled: Boolean(orgId),
  })
}

/** Department display names (edit forms, list columns). First options page only. */
export function useDepartmentNames(orgId: string): {
  getDepartmentName: (departmentId: string) => string | null
} {
  const query = useDepartmentOptions(
    orgId,
    { limit: ORG_STRUCTURE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getDepartmentName = useCallback(
    (departmentId: string) => byId.get(departmentId) ?? null,
    [byId],
  )
  return { getDepartmentName }
}

/** Position display names. First options page only. */
export function usePositionNames(orgId: string): {
  getPositionName: (positionId: string) => string | null
} {
  const query = usePositionOptions(
    orgId,
    { limit: ORG_STRUCTURE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getPositionName = useCallback(
    (positionId: string) => byId.get(positionId) ?? null,
    [byId],
  )
  return { getPositionName }
}

/** Branch display names. First options page only. */
export function useBranchNames(orgId: string): {
  getBranchName: (branchId: string) => string | null
} {
  const query = useBranchOptions(
    orgId,
    { limit: ORG_STRUCTURE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getBranchName = useCallback(
    (branchId: string) => byId.get(branchId) ?? null,
    [byId],
  )
  return { getBranchName }
}
