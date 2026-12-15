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
  getGetCampaignQueryKey,
  getGetCampaignReportQueryKey,
  getListCampaignRecipientsQueryKey,
  getListCampaignsQueryKey,
  getListOrganizationUsersQueryKey,
  leadList,
  listCampaigns,
  listOrganizationUsers,
  useActivateCampaign,
  useAddCampaignRecipient,
  useCancelCampaign,
  useCompleteCampaign,
  useCreateCampaign,
  useDeleteCampaign,
  useGetCampaign,
  useGetCampaignReport,
  useGetMe,
  useGetMyPermissions,
  useListCampaignRecipients,
  useListCampaigns,
  useListOrganizationUsers,
  useRemoveCampaignRecipient,
  useUpdateCampaign,
} from "@/api"

import { deriveCampaignAbilities } from "./lib/campaign-permissions.js"
import type {
  CampaignAbilities,
  CampaignChannel,
  CampaignDto,
  CampaignListItemDto,
  CampaignRecipientDto,
  CampaignReport,
  CampaignScope,
  CampaignStatus,
} from "./types.js"

const NO_CAMPAIGNS: CampaignListItemDto[] = []
const NO_RECIPIENTS: CampaignRecipientDto[] = []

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

export type RawCampaign = {
  id: string
  orgId: string
  name: string
  channel: CampaignChannel
  status: CampaignStatus
  startDate?: string | null
  endDate?: string | null
  costMinor?: string | null
  currencyCode?: string | null
  ownerId: string
  recipientCount: number
  attributedLeadCount: number
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeCampaign(data: RawCampaign): CampaignDto {
  return {
    id: data.id,
    orgId: data.orgId,
    name: data.name,
    channel: data.channel,
    status: data.status,
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null,
    costMinor: data.costMinor ?? null,
    currencyCode: data.currencyCode ?? null,
    ownerId: data.ownerId,
    recipientCount: data.recipientCount,
    attributedLeadCount: data.attributedLeadCount,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export function normalizeCampaignListItem(
  data: RawCampaign
): CampaignListItemDto {
  return normalizeCampaign(data)
}

export type RawCampaignRecipient = {
  id: string
  orgId: string
  campaignId: string
  leadId?: string | null
  partyId?: string | null
  addresseeKind: "lead" | "party"
  addresseeName?: string | null
  createdAt: string
}

export function normalizeCampaignRecipient(
  data: RawCampaignRecipient
): CampaignRecipientDto {
  return {
    id: data.id,
    orgId: data.orgId,
    campaignId: data.campaignId,
    leadId: data.leadId ?? null,
    partyId: data.partyId ?? null,
    addresseeKind: data.addresseeKind,
    addresseeName: data.addresseeName ?? null,
    createdAt: data.createdAt,
  }
}

export type RawCampaignReport = {
  campaignId: string
  leadsSourced: number
  convertedLeads: number
  opportunitiesWon: number
  revenueByCurrency: { currencyCode: string; amountMinor: string }[]
  costMinor?: string | null
  currencyCode?: string | null
}

export function normalizeCampaignReport(
  data: RawCampaignReport
): CampaignReport {
  return {
    campaignId: data.campaignId,
    leadsSourced: data.leadsSourced,
    convertedLeads: data.convertedLeads,
    opportunitiesWon: data.opportunitiesWon,
    revenueByCurrency: data.revenueByCurrency.map((row) => ({
      currencyCode: row.currencyCode,
      amountMinor: row.amountMinor,
    })),
    costMinor: data.costMinor ?? null,
    currencyCode: data.currencyCode ?? null,
  }
}

/* -------------------------------- queries -------------------------------- */

export interface CampaignListParams {
  page: number // 1-based
  pageSize: number
  scope: CampaignScope
  channel?: CampaignChannel
  search: string
}

export function useCampaignListQuery(
  orgId: string,
  { page, pageSize, scope, channel, search }: CampaignListParams
) {
  const trimmed = search.trim()
  const query = useListCampaigns(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      channel: channel || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeCampaignListItem(item as unknown as RawCampaign)
          )
        : NO_CAMPAIGNS,
    [responseData]
  )

  return {
    campaigns: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useCampaign(
  orgId: string,
  campaignId: string,
  options?: { enabled?: boolean }
) {
  const query = useGetCampaign(orgId, campaignId, {
    query: {
      enabled:
        Boolean(orgId) && Boolean(campaignId) && (options?.enabled ?? true),
    },
  })
  const raw = query.data?.data
  const campaign = useMemo(
    () => (raw ? normalizeCampaign(raw as unknown as RawCampaign) : null),
    [raw]
  )
  return { campaign, isLoading: query.isLoading, error: query.error }
}

export function useCampaignReport(orgId: string, campaignId: string) {
  const query = useGetCampaignReport(orgId, campaignId, {
    query: { enabled: Boolean(orgId) && Boolean(campaignId) },
  })
  const raw = query.data?.data
  const report = useMemo(
    () =>
      raw ? normalizeCampaignReport(raw as unknown as RawCampaignReport) : null,
    [raw]
  )
  return {
    report,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface CampaignRecipientsParams {
  page: number // 1-based
  pageSize: number
}

export function useCampaignRecipientsQuery(
  orgId: string,
  campaignId: string,
  { page, pageSize }: CampaignRecipientsParams
) {
  const query = useListCampaignRecipients(
    orgId,
    campaignId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeCampaignRecipient(item as unknown as RawCampaignRecipient)
          )
        : NO_RECIPIENTS,
    [responseData]
  )

  return {
    recipients: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useCampaignAbilities(orgId: string): CampaignAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canDelete: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveCampaignAbilities(s)
  }, [snapshot])
}

/** The signed-in user, for defaulting the campaign owner in the create form. */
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
 * (active members only; option id = `userId`, the id a campaign owner holds).
 * Private copy of the lead-module helper (same shape, same page size).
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
      "campaign-member-options",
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

/**
 * Active member names for display (list/detail owner columns). First page
 * only; an owner outside it falls back to the `unknownOwner` copy.
 * Private copy of the lead-module helper.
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

const CAMPAIGN_OPTIONS_PAGE_SIZE = 20

/**
 * Campaigns as an async combobox source (lead create-form attribution
 * picker). There is no campaign options endpoint in v1 (SPEC §6.1 lists
 * exactly 12 endpoints), so this pages the offset-paginated campaign list
 * and filters client-side to DRAFT / ACTIVE — only those can take
 * attribution (CAM-R2). Mirrors `useMemberOptions`: debounced search,
 * nothing fetched until the list is first opened.
 */
export function useCampaignOptions(orgId: string): AsyncOptionsSource {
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
      ...getListCampaignsQueryKey(orgId),
      "campaign-options",
      { search: committed },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listCampaigns(
        orgId,
        {
          page: pageParam,
          pageSize: CAMPAIGN_OPTIONS_PAGE_SIZE,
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
        // Only DRAFT / ACTIVE campaigns can take attribution (CAM-R2).
        if (item.status !== "DRAFT" && item.status !== "ACTIVE") continue
        byId.set(item.id, { id: item.id, name: item.name })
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

const LEAD_OPTIONS_PAGE_SIZE = 20

/**
 * Leads as an async combobox source (recipient add: enrol a lead).
 * Pages the offset-paginated lead list; option name is the company name
 * when set, else the contact name. Mirrors `useMemberOptions`.
 */
export function useLeadOptions(orgId: string): AsyncOptionsSource {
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
      ...getListCampaignsQueryKey(orgId),
      "campaign-lead-options",
      { search: committed },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await leadList(
        orgId,
        {
          page: pageParam,
          pageSize: LEAD_OPTIONS_PAGE_SIZE,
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
        byId.set(item.id, {
          id: item.id,
          name: item.companyName ?? item.contactName,
        })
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

/* ------------------------------- mutations ------------------------------- */

function useInvalidateCampaigns(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (campaignId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListCampaignsQueryKey(orgId),
        }),
        campaignId
          ? queryClient.invalidateQueries({
              queryKey: getGetCampaignQueryKey(orgId, campaignId),
            })
          : Promise.resolve(),
        campaignId
          ? queryClient.invalidateQueries({
              queryKey: getGetCampaignReportQueryKey(orgId, campaignId),
            })
          : Promise.resolve(),
        campaignId
          ? queryClient.invalidateQueries({
              queryKey: getListCampaignRecipientsQueryKey(orgId, campaignId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId]
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateCampaignMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useCreateCampaign({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, campaignId, data })` */
export function useUpdateCampaignMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useUpdateCampaign({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.campaignId) },
  })
}

/** `mutateAsync({ orgId, campaignId })` */
export function useDeleteCampaignMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useDeleteCampaign({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, campaignId })` */
export function useActivateCampaignMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useActivateCampaign({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.campaignId) },
  })
}

/** `mutateAsync({ orgId, campaignId })` */
export function useCompleteCampaignMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useCompleteCampaign({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.campaignId) },
  })
}

/** `mutateAsync({ orgId, campaignId })` */
export function useCancelCampaignMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useCancelCampaign({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.campaignId) },
  })
}

/** `mutateAsync({ orgId, campaignId, data: { leadId } | { partyId } })` */
export function useAddCampaignRecipientMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useAddCampaignRecipient({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.campaignId) },
  })
}

/** `mutateAsync({ orgId, campaignId, recipientId })` */
export function useRemoveCampaignRecipientMutation(orgId: string) {
  const invalidate = useInvalidateCampaigns(orgId)
  return useRemoveCampaignRecipient({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.campaignId) },
  })
}
