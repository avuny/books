/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query"
import type {
  PermissionSnapshot,
  PermissionStatement,
} from "@avuny/contracts"
import type {
  AsyncOptionsSource,
  ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  getActivityListQueryKey,
  getGetActivityQueryKey,
  getLeadOptionsQueryKey,
  getListOrganizationUsersQueryKey,
  getOpportunityOptionsQueryKey,
  leadOptions,
  listOrganizationUsers,
  opportunityOptions,
  useActivityCancel,
  useActivityComplete,
  useActivityCreate,
  useActivityDelete,
  useActivityUpdate,
  useActivityList,
  useGetActivity,
  useGetMyPermissions,
  useLeadOptions,
  useListOrganizationUsers,
  useOpportunityOptions,
} from "@/api"
import { useCursorOptions } from "@/features/lib/options/use-cursor-options.js"

import { deriveActivityAbilities } from "./lib/activity-permissions.js"
import type {
  ActivityAbilities,
  ActivityDto,
  ActivityListItemDto,
  ActivityStatus,
  ActivityType,
} from "./types.js"

const NO_ACTIVITIES: ActivityListItemDto[] = []

function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionStatement {
  return {
    effect: s.effect === "deny" ? ("deny" as const) : ("allow" as const),
    resource: s.resource as PermissionStatement["resource"],
    action: s.action as PermissionStatement["action"],
    resourceId: s.resourceId ?? "*",
  }
}

/* ------------------------------ normalizers ------------------------------ */
export type RawActivity = {
  id: string
  orgId: string
  leadId?: string | null
  opportunityId?: string | null
  type: ActivityType
  status: ActivityStatus
  title: string
  body?: string | null
  dueAt?: string | null
  completedAt?: string | null
  cancelledAt?: string | null
  outcome?: string | null
  assigneeId: string
  followUpActivityId?: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeActivity(data: RawActivity): ActivityDto {
  return {
    id: data.id,
    orgId: data.orgId,
    leadId: data.leadId ?? null,
    opportunityId: data.opportunityId ?? null,
    type: data.type,
    status: data.status,
    title: data.title,
    body: data.body ?? null,
    dueAt: data.dueAt ?? null,
    completedAt: data.completedAt ?? null,
    cancelledAt: data.cancelledAt ?? null,
    outcome: data.outcome ?? null,
    assigneeId: data.assigneeId,
    followUpActivityId: data.followUpActivityId ?? null,
    createdBy: data.createdBy,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawActivityListItem = Omit<RawActivity, "body">

export function normalizeActivityListItem(
  data: RawActivityListItem,
): ActivityListItemDto {
  return {
    ...normalizeActivity({ ...data, body: null }),
  }
}

/* -------------------------------- queries -------------------------------- */
export interface ActivityListParams {
  page: number // 1-based
  pageSize: number
  leadId?: string
  opportunityId?: string
  type?: ActivityType
  assigneeId?: string
  completed?: boolean
  overdue?: boolean
  search: string
}

export function useActivityListQuery(
  orgId: string,
  {
    page,
    pageSize,
    leadId,
    opportunityId,
    type,
    assigneeId,
    completed,
    overdue,
    search,
  }: ActivityListParams,
) {
  const trimmed = search.trim()
  const query = useActivityList(
    orgId,
    {
      page,
      pageSize,
      leadId: leadId || undefined,
      opportunityId: opportunityId || undefined,
      type: type || undefined,
      assigneeId: assigneeId || undefined,
      completed: completed ?? undefined,
      overdue: overdue ?? undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeActivityListItem(item as unknown as RawActivityListItem),
          )
        : NO_ACTIVITIES,
    [responseData],
  )

  return {
    activities: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useActivity(orgId: string, activityId: string) {
  const query = useGetActivity(orgId, activityId, {
    query: { enabled: Boolean(orgId) && Boolean(activityId) },
  })
  const raw = query.data?.data
  const activity = useMemo(
    () => (raw ? normalizeActivity(raw as unknown as RawActivity) : null),
    [raw],
  )
  return { activity, isLoading: query.isLoading, error: query.error }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useActivityAbilities(orgId: string): ActivityAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canDelete: false,
        canComplete: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveActivityAbilities(s)
  }, [snapshot])
}

/** Leads as an async combobox source (parent picker in the create form). */
export function useLeadOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getLeadOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) =>
      (await leadOptions(orgId, { cursor, search, limit }, { signal })).data,
    enabled: Boolean(orgId),
  })
}

/** Deals as an async combobox source (parent picker in the create form). */
export function useOpportunityOptionsSource(
  orgId: string,
): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getOpportunityOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) =>
      (await opportunityOptions(orgId, { cursor, search, limit }, { signal }))
        .data,
    enabled: Boolean(orgId),
  })
}

const PARENT_NAME_PAGE_SIZE = 50

/**
 * Lead names for display (follow-ups parent column). First page only (50);
 * a lead outside it falls back to the `unknownParent` copy.
 */
export function useLeadNames(orgId: string): {
  getLeadName: (leadId: string) => string | null
} {
  const query = useLeadOptions(orgId, { limit: PARENT_NAME_PAGE_SIZE })
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getLeadName = useCallback(
    (leadId: string) => byId.get(leadId) ?? null,
    [byId],
  )
  return { getLeadName }
}

/**
 * Deal names for display (follow-ups parent column). First page only (50);
 * a deal outside it falls back to the `unknownParent` copy.
 */
export function useOpportunityNames(orgId: string): {
  getOpportunityName: (opportunityId: string) => string | null
} {
  const query = useOpportunityOptions(orgId, { limit: PARENT_NAME_PAGE_SIZE })
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getOpportunityName = useCallback(
    (opportunityId: string) => byId.get(opportunityId) ?? null,
    [byId],
  )
  return { getOpportunityName }
}

const MEMBER_OPTIONS_PAGE_SIZE = 20

/**
 * Org members as an async combobox source (assignee picker). There is no
 * member options endpoint, so this pages the offset-paginated member list
 * (active members only; option id = `userId`, the id an assignee holds).
 * Private copy of the lead-module's `useMemberOptions` (features never
 * deep-import each other; see the web AGENTS.md §5 note).
 */
export function useMemberOptions(orgId: string): AsyncOptionsSource {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [committed, setCommitted] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const onSearchChange = useCallback((text: string) => {
    const next = text.trim()
    setSearch(next)
    clearTimeout(timer.current)
    if (next === "") setCommitted("")
    else timer.current = setTimeout(() => setCommitted(next), 300)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const onOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next)
      if (!next) onSearchChange("")
    },
    [onSearchChange],
  )

  const query = useInfiniteQuery({
    queryKey: [
      ...getListOrganizationUsersQueryKey(orgId),
      "activity-member-options",
      { search: committed },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listOrganizationUsers(
        orgId,
        {
          page: pageParam,
          pageSize: MEMBER_OPTIONS_PAGE_SIZE,
          isActive: "true",
          search: committed || undefined,
        },
        { signal },
      )
      return res.data
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.flatMap((p) => p.items).length
      return loaded < lastPage.total ? pages.length + 1 : undefined
    },
    enabled: Boolean(orgId) && open,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })

  const options = useMemo(() => {
    const byId = new Map<string, ComboboxOption>()
    for (const page of query.data?.pages ?? []) {
      for (const item of page.items) {
        byId.set(item.userId, { id: item.userId, name: item.username })
      }
    }
    return [...byId.values()]
  }, [query.data])

  const { fetchNextPage, refetch } = query
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const retry = useCallback(() => void refetch(), [refetch])

  return {
    options,
    isLoading: query.isLoading,
    isSearching: search !== committed || query.isPlaceholderData,
    isError: query.isError,
    hasNextPage: query.hasNextPage && !query.isPlaceholderData,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: loadMore,
    retry,
    search,
    onSearchChange,
    onOpenChange,
  }
}

const MEMBER_NAME_PAGE_SIZE = 100

/**
 * Active member names for display (assignee columns). First page only; an
 * assignee outside it falls back to the `unknownAssignee` copy.
 */
export function useMemberNames(orgId: string): {
  getMemberName: (userId: string) => string | null
} {
  const query = useListOrganizationUsers(orgId, {
    page: 1,
    pageSize: MEMBER_NAME_PAGE_SIZE,
    isActive: "true",
  })
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.userId, item.username)
    }
    return map
  }, [query.data])
  const getMemberName = useCallback(
    (userId: string) => byId.get(userId) ?? null,
    [byId],
  )
  return { getMemberName }
}

/* ------------------------------- mutations ------------------------------- */

function useInvalidateActivities(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (activityId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getActivityListQueryKey(orgId),
        }),
        activityId
          ? queryClient.invalidateQueries({
              queryKey: getGetActivityQueryKey(orgId, activityId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateActivityMutation(orgId: string) {
  const invalidate = useInvalidateActivities(orgId)
  return useActivityCreate({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, activityId, data })` */
export function useUpdateActivityMutation(orgId: string) {
  const invalidate = useInvalidateActivities(orgId)
  return useActivityUpdate({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.activityId) },
  })
}

/** `mutateAsync({ orgId, activityId })` */
export function useDeleteActivityMutation(orgId: string) {
  const invalidate = useInvalidateActivities(orgId)
  return useActivityDelete({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, activityId, data })` */
export function useCompleteActivityMutation(orgId: string) {
  const invalidate = useInvalidateActivities(orgId)
  return useActivityComplete({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.activityId) },
  })
}

/** `mutateAsync({ orgId, activityId, data })` */
export function useCancelActivityMutation(orgId: string) {
  const invalidate = useInvalidateActivities(orgId)
  return useActivityCancel({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.activityId) },
  })
}
