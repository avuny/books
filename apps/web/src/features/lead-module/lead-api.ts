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
  getGetLeadQueryKey,
  getGetMySidebarQueryKey,
  getLeadListQueryKey,
  getListOrganizationUsersQueryKey,
  listOrganizationUsers,
  useConvertLead,
  useCreateLead,
  useDeleteLead,
  useDisqualifyLead,
  useGetLead,
  useGetMe,
  useGetMyPermissions,
  useGetMySidebar,
  useLeadList,
  useListOrganizationUsers,
  useQualifyLead,
  useReopenLead,
  useUpdateLead,
} from "@/api"

import { deriveLeadAbilities } from "./lib/lead-permissions.js"
import type {
  LeadAbilities,
  LeadDto,
  LeadListItemDto,
  LeadScope,
  LeadSource,
  LeadStatus,
} from "./types.js"

const NO_LEADS: LeadListItemDto[] = []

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

export type RawLead = {
  id: string
  orgId: string
  ownerId: string
  companyName?: string | null
  contactName: string
  email?: string | null
  phone?: string | null
  source?: LeadSource | null
  status: LeadStatus
  disqualifiedReason?: string | null
  convertedPartyId?: string | null
  campaignId?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeLead(data: RawLead): LeadDto {
  return {
    id: data.id,
    orgId: data.orgId,
    ownerId: data.ownerId,
    companyName: data.companyName ?? null,
    contactName: data.contactName,
    email: data.email ?? null,
    phone: data.phone ?? null,
    source: data.source ?? null,
    status: data.status,
    disqualifiedReason: data.disqualifiedReason ?? null,
    convertedPartyId: data.convertedPartyId ?? null,
    campaignId: data.campaignId ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawLeadListItem = Omit<RawLead, "disqualifiedReason">

export function normalizeLeadListItem(data: RawLeadListItem): LeadListItemDto {
  return {
    id: data.id,
    orgId: data.orgId,
    ownerId: data.ownerId,
    companyName: data.companyName ?? null,
    contactName: data.contactName,
    email: data.email ?? null,
    phone: data.phone ?? null,
    source: data.source ?? null,
    status: data.status,
    convertedPartyId: data.convertedPartyId ?? null,
    campaignId: data.campaignId ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

/* -------------------------------- queries -------------------------------- */

export interface LeadListParams {
  page: number // 1-based
  pageSize: number
  scope: LeadScope
  search: string
  ownerId?: string
  source?: LeadSource
}

export function useLeadListQuery(
  orgId: string,
  { page, pageSize, scope, search, ownerId, source }: LeadListParams,
) {
  const trimmed = search.trim()
  const query = useLeadList(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      ownerId: ownerId || undefined,
      source: source || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeLeadListItem(item as unknown as RawLeadListItem),
          )
        : NO_LEADS,
    [responseData],
  )

  return {
    leads: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useLead(orgId: string, leadId: string) {
  const query = useGetLead(orgId, leadId, {
    query: { enabled: Boolean(orgId) && Boolean(leadId) },
  })
  const raw = query.data?.data
  const lead = useMemo(
    () => (raw ? normalizeLead(raw as unknown as RawLead) : null),
    [raw],
  )
  return { lead, isLoading: query.isLoading, error: query.error }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useLeadAbilities(orgId: string): LeadAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canDelete: false,
        canQualify: false,
        canConvert: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveLeadAbilities(s)
  }, [snapshot])
}

/**
 * Whether the sales module is enabled for this organization, derived from
 * the server-provided sidebar: a `sales` heading is present only when the
 * sales module is enabled AND the user holds at least one sales permission.
 * There is no module-state endpoint in the web API; replace this derivation
 * if one lands. Cosmetic only — the server enforces everything.
 */
export function useSalesEnabled(orgId: string): {
  salesEnabled: boolean
  isLoading: boolean
} {
  const query = useGetMySidebar(orgId, {
    query: { queryKey: getGetMySidebarQueryKey(orgId) },
  })
  const headings = query.data?.data ?? []
  const salesEnabled = headings.some((heading) => heading.name === "sales")
  return { salesEnabled, isLoading: query.isLoading }
}

/** Whether the CRM module shows in the sidebar (enabled + permitted). */
export function useCrmVisible(orgId: string): {
  crmVisible: boolean
  isLoading: boolean
} {
  const query = useGetMySidebar(orgId, {
    query: { queryKey: getGetMySidebarQueryKey(orgId) },
  })
  const headings = query.data?.data ?? []
  const crmVisible = headings.some((heading) => heading.name === "crm")
  return { crmVisible, isLoading: query.isLoading }
}

/** The signed-in user, for defaulting the lead owner in the create form. */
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
 * (active members only; option id = `userId`, the id a lead owner holds).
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
    [onSearchChange],
  )

  const query = useInfiniteQuery({
    queryKey: [
      ...getListOrganizationUsersQueryKey(orgId),
      "lead-member-options",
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

const OWNER_NAME_PAGE_SIZE = 100

/** Active members (first page) for the owner filter select. */
export function useMemberFilterOptions(orgId: string): {
  members: { id: string; name: string }[]
} {
  const query = useListOrganizationUsers(
    orgId,
    { page: 1, pageSize: OWNER_NAME_PAGE_SIZE, isActive: "true" },
    { query: { placeholderData: keepPreviousData } },
  )
  const members = useMemo(
    () =>
      (query.data?.data.items ?? []).map((item) => ({
        id: item.userId,
        name: item.username,
      })),
    [query.data],
  )
  return { members }
}

/**
 * Active member names for display (list/detail owner columns). First page
 * only; an owner outside it falls back to the `unknownOwner` copy.
 */
export function useMemberNames(orgId: string): {
  getOwnerName: (userId: string) => string | null
} {
  const query = useListOrganizationUsers(
    orgId,
    { page: 1, pageSize: OWNER_NAME_PAGE_SIZE, isActive: "true" },
    { query: { placeholderData: keepPreviousData } },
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
    [byId],
  )
  return { getOwnerName }
}

/* ------------------------------- mutations ------------------------------- */

function useInvalidateLeads(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (leadId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getLeadListQueryKey(orgId),
        }),
        leadId
          ? queryClient.invalidateQueries({
              queryKey: getGetLeadQueryKey(orgId, leadId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useCreateLead({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, leadId, data })` */
export function useUpdateLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useUpdateLead({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.leadId) },
  })
}

/** `mutateAsync({ orgId, leadId })` */
export function useDeleteLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useDeleteLead({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, leadId })` */
export function useQualifyLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useQualifyLead({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.leadId) },
  })
}

/** `mutateAsync({ orgId, leadId, data: { reason } })` */
export function useDisqualifyLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useDisqualifyLead({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.leadId) },
  })
}

/** `mutateAsync({ orgId, leadId })` */
export function useConvertLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useConvertLead({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.leadId) },
  })
}

/** `mutateAsync({ orgId, leadId })` */
export function useReopenLeadMutation(orgId: string) {
  const invalidate = useInvalidateLeads(orgId)
  return useReopenLead({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.leadId) },
  })
}
