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
import type { PermissionSnapshot, PermissionStatement } from "@avuny/contracts"
import type {
  AsyncOptionsSource,
  ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  getGetOpportunityQueryKey,
  getLeadOptionsQueryKey,
  getListOrganizationUsersQueryKey,
  getOpportunityListQueryKey,
  getOpportunityOptionsQueryKey,
  getOpportunityPipelineQueryKey,
  getOpportunityPipelineReportQueryKey,
  leadOptions,
  listOrganizationUsers,
  useAdvanceOpportunity,
  useCreateOpportunity,
  useGetLead,
  useGetMe,
  useGetMyPermissions,
  useGetOpportunity,
  useGetParty,
  useLeadOptions,
  useListOrganizationUsers,
  useLoseOpportunity,
  useOpportunityList,
  useOpportunityPipeline,
  useOpportunityPipelineReport,
  useReopenOpportunity,
  useUpdateOpportunity,
  useWinOpportunity,
} from "@/api"
import { useCursorOptions } from "../lib/options/use-cursor-options.js"

import { deriveOpportunityAbilities } from "./lib/opportunity-permissions.js"
import type {
  OpportunityAbilities,
  OpportunityDto,
  OpportunityListItemDto,
  OpportunityScope,
  OpportunityStage,
  PipelineReportResponse,
  PipelineStageSummary,
} from "./types.js"

const NO_OPPORTUNITIES: OpportunityListItemDto[] = []
const NO_STAGES: PipelineStageSummary[] = []

export function normalizeStatement(s: {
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
export type RawOpportunity = {
  id: string
  orgId: string
  leadId: string
  partyId?: string | null
  ownerId: string
  title: string
  amountMinor: string
  currencyCode: string
  stage: OpportunityStage
  expectedCloseDate?: string | null
  lostReason?: string | null
  wonAt?: string | null
  lostAt?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeOpportunity(data: RawOpportunity): OpportunityDto {
  return {
    id: data.id,
    orgId: data.orgId,
    leadId: data.leadId,
    partyId: data.partyId ?? null,
    ownerId: data.ownerId,
    title: data.title,
    amountMinor: data.amountMinor,
    currencyCode: data.currencyCode,
    stage: data.stage,
    expectedCloseDate: data.expectedCloseDate ?? null,
    lostReason: data.lostReason ?? null,
    wonAt: data.wonAt ?? null,
    lostAt: data.lostAt ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawOpportunityListItem = Omit<RawOpportunity, "lostReason">

export function normalizeOpportunityListItem(
  data: RawOpportunityListItem
): OpportunityListItemDto {
  // List rows carry no lost reason; the normalized DTO (minus that key) is
  // exactly the list-item shape.
  return normalizeOpportunity(data)
}

/* -------------------------------- queries -------------------------------- */
export interface OpportunityListParams {
  page: number // 1-based
  pageSize: number
  scope: OpportunityScope
  search: string
  ownerId?: string
  leadId?: string
}

export function useOpportunityListQuery(
  orgId: string,
  { page, pageSize, scope, search, ownerId, leadId }: OpportunityListParams
) {
  const trimmed = search.trim()
  const query = useOpportunityList(
    orgId,
    {
      page,
      pageSize,
      stage: scope === "all" ? undefined : scope,
      ownerId: ownerId || undefined,
      leadId: leadId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeOpportunityListItem(
              item as unknown as RawOpportunityListItem
            )
          )
        : NO_OPPORTUNITIES,
    [responseData]
  )

  return {
    opportunities: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useOpportunity(orgId: string, opportunityId: string) {
  const query = useGetOpportunity(orgId, opportunityId, {
    query: { enabled: Boolean(orgId) && Boolean(opportunityId) },
  })
  const raw = query.data?.data
  const opportunity = useMemo(
    () => (raw ? normalizeOpportunity(raw as unknown as RawOpportunity) : null),
    [raw]
  )
  return { opportunity, isLoading: query.isLoading, error: query.error }
}

/** Pipeline board data: per-stage summaries + all open/closed deal items. */
export function useOpportunityPipelineQuery(orgId: string) {
  const query = useOpportunityPipeline(orgId, {
    query: { placeholderData: keepPreviousData },
  })
  const responseData = query.data?.data
  const stages = useMemo<PipelineStageSummary[]>(
    () => responseData?.stages ?? NO_STAGES,
    [responseData]
  )
  const items = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeOpportunityListItem(
              item as unknown as RawOpportunityListItem
            )
          )
        : NO_OPPORTUNITIES,
    [responseData]
  )
  return {
    stages,
    items,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** Pipeline report: win rate, average deal size and aging (DEAL-P4-01). */
export function useOpportunityPipelineReportQuery(orgId: string) {
  const query = useOpportunityPipelineReport(orgId, undefined, {
    query: { placeholderData: keepPreviousData },
  })
  const report = useMemo<PipelineReportResponse | null>(
    () => (query.data?.data ?? null) as PipelineReportResponse | null,
    [query.data]
  )
  return {
    report,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useOpportunityAbilities(orgId: string): OpportunityAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canWin: false,
        canLose: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveOpportunityAbilities(s)
  }, [snapshot])
}

/** The signed-in user, for defaulting the deal owner in the create form. */
export function useCurrentUser(): {
  userId: string | null
  name: string | null
} {
  const query = useGetMe()
  const me = query.data?.data
  return { userId: me?.id ?? null, name: me?.name ?? null }
}

const MEMBER_OPTIONS_PAGE_SIZE = 20

/**
 * Org members as an async combobox source (owner picker). There is no
 * member options endpoint, so this pages the offset-paginated member list
 * (active members only; option id = `userId`, the id a deal owner holds).
 * Mirrors `useCursorOptions`: debounced search, nothing fetched until the
 * list is first opened.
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
    [onSearchChange]
  )

  const query = useInfiniteQuery({
    queryKey: [
      ...getListOrganizationUsersQueryKey(orgId),
      "opportunity-member-options",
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
        { signal }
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

const OWNER_NAME_PAGE_SIZE = 100

/** Active members (first page) for the owner filter select. */
export function useMemberFilterOptions(orgId: string): {
  members: { id: string; name: string }[]
} {
  const query = useListOrganizationUsers(
    orgId,
    { page: 1, pageSize: OWNER_NAME_PAGE_SIZE, isActive: "true" },
    { query: { placeholderData: keepPreviousData } }
  )
  const members = useMemo(
    () =>
      (query.data?.data.items ?? []).map((item) => ({
        id: item.userId,
        name: item.username,
      })),
    [query.data]
  )
  return { members }
}

/**
 * Active member names for display (list/board owner columns). First page
 * only; an owner outside it falls back to the `unknownOwner` copy.
 */
export function useMemberNames(orgId: string): {
  getOwnerName: (userId: string) => string | null
} {
  const query = useListOrganizationUsers(
    orgId,
    { page: 1, pageSize: OWNER_NAME_PAGE_SIZE, isActive: "true" },
    { query: { placeholderData: keepPreviousData } }
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.userId, item.username)
    }
    return map
  }, [query.data])
  const getOwnerName = useCallback(
    (userId: string) => byId.get(userId) ?? null,
    [byId]
  )
  return { getOwnerName }
}

/** Leads as an async combobox source (lead picker in the create form). */
export function useLeadOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getLeadOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) =>
      (await leadOptions(orgId, { cursor, search, limit }, { signal })).data,
    enabled: Boolean(orgId),
  })
}

const LEAD_NAME_PAGE_SIZE = 50

/**
 * Lead names for display (list/board lead columns) and for the lead filter
 * select. First page only (50); a lead outside it falls back to the
 * `unknownLead` copy. The detail page loads its lead by id instead.
 */
export function useLeadNames(orgId: string): {
  leads: { id: string; name: string }[]
  getLeadName: (leadId: string) => string | null
} {
  const query = useLeadOptions(orgId, { limit: LEAD_NAME_PAGE_SIZE })
  const leads = useMemo(
    () =>
      (query.data?.data.items ?? []).map((item) => ({
        id: item.id,
        name: item.name,
      })),
    [query.data]
  )
  const byId = useMemo(() => new Map(leads.map((l) => [l.id, l.name])), [leads])
  const getLeadName = useCallback(
    (leadId: string) => byId.get(leadId) ?? null,
    [byId]
  )
  return { leads, getLeadName }
}

/** One lead by id, for the deal detail page. */
export function useLead(orgId: string, leadId: string | null) {
  const query = useGetLead(orgId, leadId ?? "", {
    query: { enabled: Boolean(orgId) && Boolean(leadId) },
  })
  const raw = query.data?.data
  const lead = useMemo(() => {
    if (!raw) return null
    const companyName = (raw as { companyName?: string | null }).companyName
    const contactName = (raw as { contactName?: string | null }).contactName
    return {
      id: (raw as { id: string }).id,
      displayName: companyName ?? contactName ?? "",
      status: (raw as { status?: string | null }).status ?? null,
      convertedPartyId:
        (raw as { convertedPartyId?: string | null }).convertedPartyId ?? null,
    }
  }, [raw])
  return { lead, isLoading: query.isLoading, error: query.error }
}

/** The linked customer, for the deal detail page (null when not converted). */
export function useLinkedParty(orgId: string, partyId: string | null) {
  const query = useGetParty(
    orgId,
    partyId ?? "",
    { role: "CUSTOMER" },
    {
      query: { enabled: Boolean(orgId) && Boolean(partyId) },
    }
  )
  const raw = query.data?.data
  const party = useMemo(
    () => (raw ? { id: raw.id, displayName: raw.displayName } : null),
    [raw]
  )
  return { party, isLoading: query.isLoading, error: query.error }
}

/* ------------------------------- mutations ------------------------------- */

function useInvalidateOpportunities(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (opportunityId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getOpportunityListQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getOpportunityPipelineQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getOpportunityPipelineReportQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getOpportunityOptionsQueryKey(orgId),
        }),
        opportunityId
          ? queryClient.invalidateQueries({
              queryKey: getGetOpportunityQueryKey(orgId, opportunityId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId]
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateOpportunityMutation(orgId: string) {
  const invalidate = useInvalidateOpportunities(orgId)
  return useCreateOpportunity({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, opportunityId, data })` */
export function useUpdateOpportunityMutation(orgId: string) {
  const invalidate = useInvalidateOpportunities(orgId)
  return useUpdateOpportunity({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.opportunityId) },
  })
}

/** `mutateAsync({ orgId, opportunityId, data: { stage } })` */
export function useAdvanceOpportunityMutation(orgId: string) {
  const invalidate = useInvalidateOpportunities(orgId)
  return useAdvanceOpportunity({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.opportunityId) },
  })
}

/** `mutateAsync({ orgId, opportunityId })` */
export function useWinOpportunityMutation(orgId: string) {
  const invalidate = useInvalidateOpportunities(orgId)
  return useWinOpportunity({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.opportunityId) },
  })
}

/** `mutateAsync({ orgId, opportunityId, data: { reason } })` */
export function useLoseOpportunityMutation(orgId: string) {
  const invalidate = useInvalidateOpportunities(orgId)
  return useLoseOpportunity({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.opportunityId) },
  })
}

/** `mutateAsync({ orgId, opportunityId })` */
export function useReopenOpportunityMutation(orgId: string) {
  const invalidate = useInvalidateOpportunities(orgId)
  return useReopenOpportunity({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.opportunityId) },
  })
}
