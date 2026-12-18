/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 *
 * RECONCILED (Bot-007, 2026-12-03): the operationIds, DTOs and field
 * names match `packages/contracts/src/leave` exactly. The server sends
 * no denormalized employee / leave-type names — display names are
 * resolved client-side (`useEmployeeNames` / `useLeaveTypeNames`).
 * There is no leave-request delete (D-LVE-1: cancel instead), no
 * separate approve/reject calls (`decideLeaveRequest` covers both),
 * and no team-calendar endpoint (the calendar is derived from
 * `listLeaveRequests`). List visibility ("mine" / "reports" / "all")
 * is enforced by the server from the caller's grants (D-EMP-8);
 * there is no scope query param. Balances need a concrete employeeId:
 * there is no "my employee" endpoint in v1, so a balances query
 * without an employee is disabled and the UI shows its empty state.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import {
  EMPLOYEE_OPTION_MAX_LIMIT,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"
import type {
  AsyncOptionsSource,
  ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  getGetLeaveRequestQueryKey,
  getGetLeaveTypeQueryKey,
  getListLeaveBalancesQueryKey,
  getListLeaveLedgerQueryKey,
  getListLeavePoliciesQueryKey,
  getListLeaveRequestsQueryKey,
  getListLeaveTypesQueryKey,
  listLeaveRequests,
  listLeaveTypes,
  previewLeaveDayCount,
  useAdjustLeaveLedger,
  useCancelLeaveRequest,
  useCreateLeavePolicy,
  useCreateLeaveRequest,
  useCreateLeaveType,
  useDecideLeaveRequest,
  useDeleteLeavePolicy,
  useDeleteLeaveType,
  useEmployeeOptions,
  useGetLeaveRequest,
  useGetLeaveType,
  useGetMyPermissions,
  useListLeaveBalances,
  useListLeaveLedger,
  useListLeavePolicies,
  useListLeaveRequests,
  useListLeaveTypes,
  useRunLeaveAccrual,
  useSubmitLeaveRequest,
  useUpdateLeavePolicy,
  useUpdateLeaveRequest,
  useUpdateLeaveType,
} from "@/api"
import type { PreviewLeaveDayCountInput } from "@/api/model/leave"

import { deriveLeaveAbilities } from "./lib/leave-permissions.js"
import type {
  LeaveAbilities,
  LeaveBalanceDto,
  LeaveLedgerEntryDto,
  LeavePolicyDto,
  LeaveRequestDto,
  LeaveRequestScope,
  LeaveTypeDto,
  LeaveTypeStatus,
  TeamCalendarEntryDto,
} from "./types.js"

const NO_REQUESTS: LeaveRequestDto[] = []
const NO_TYPES: LeaveTypeDto[] = []
const NO_POLICIES: LeavePolicyDto[] = []
const NO_BALANCES: LeaveBalanceDto[] = []
const NO_LEDGER: LeaveLedgerEntryDto[] = []
const NO_CALENDAR: TeamCalendarEntryDto[] = []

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

/** The generated client already returns the contracts DTO shape. */
export type RawLeaveRequest = LeaveRequestDto

export function normalizeLeaveRequest(
  data: RawLeaveRequest,
): LeaveRequestDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    leaveTypeId: data.leaveTypeId,
    startDate: data.startDate,
    endDate: data.endDate,
    startHalfDay: data.startHalfDay,
    endHalfDay: data.endHalfDay,
    daysHalfUnits: data.daysHalfUnits,
    status: data.status,
    requestedBy: data.requestedBy,
    approvers: data.approvers,
    currentApproverId: data.currentApproverId,
    decidedBy: data.decidedBy,
    decidedAt: data.decidedAt,
    decisionNote: data.decisionNote,
    reason: data.reason,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawLeaveType = LeaveTypeDto

export function normalizeLeaveType(data: RawLeaveType): LeaveTypeDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    nameEn: data.nameEn,
    nameAr: data.nameAr,
    paid: data.paid,
    requiresAttachment: data.requiresAttachment,
    maxConsecutiveDays: data.maxConsecutiveDays,
    accrualRuleRef: data.accrualRuleRef,
    carryOverMode: data.carryOverMode,
    carryOverMaxHalfUnits: data.carryOverMaxHalfUnits,
    restriction: data.restriction,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawLeavePolicy = LeavePolicyDto

export function normalizeLeavePolicy(data: RawLeavePolicy): LeavePolicyDto {
  return {
    id: data.id,
    orgId: data.orgId,
    leaveTypeId: data.leaveTypeId,
    gradeId: data.gradeId,
    branchId: data.branchId,
    contractType: data.contractType,
    entitlementHalfUnits: data.entitlementHalfUnits,
    effectiveFrom: data.effectiveFrom,
    effectiveTo: data.effectiveTo,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawLeaveBalance = LeaveBalanceDto

export function normalizeLeaveBalance(
  data: RawLeaveBalance,
): LeaveBalanceDto {
  return {
    employeeId: data.employeeId,
    leaveTypeId: data.leaveTypeId,
    balanceHalfUnits: data.balanceHalfUnits,
    accruedHalfUnits: data.accruedHalfUnits,
    usedHalfUnits: data.usedHalfUnits,
    asOfDate: data.asOfDate,
  }
}

export type RawLeaveLedgerEntry = LeaveLedgerEntryDto

export function normalizeLeaveLedgerEntry(
  data: RawLeaveLedgerEntry,
): LeaveLedgerEntryDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    leaveTypeId: data.leaveTypeId,
    leaveRequestId: data.leaveRequestId,
    entryType: data.entryType,
    quantityHalfUnits: data.quantityHalfUnits,
    reason: data.reason,
    effectiveDate: data.effectiveDate,
    period: data.period,
    idempotencyKey: data.idempotencyKey,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

/* -------------------------------- queries -------------------------------- */

export interface LeaveRequestListParams {
  page: number // 1-based
  pageSize: number
  scope: LeaveRequestScope
  search: string
  employeeId?: string
  leaveTypeId?: string
}

export function useLeaveRequestListQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    search,
    employeeId,
    leaveTypeId,
  }: LeaveRequestListParams,
) {
  const trimmed = search.trim()
  const query = useListLeaveRequests(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
      leaveTypeId: leaveTypeId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeLeaveRequest(item))
        : NO_REQUESTS,
    [responseData],
  )

  return {
    requests: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useLeaveRequest(orgId: string, leaveRequestId: string) {
  const query = useGetLeaveRequest(orgId, leaveRequestId, {
    query: { enabled: Boolean(orgId) && Boolean(leaveRequestId) },
  })
  const raw = query.data?.data
  const request = useMemo(
    () => (raw ? normalizeLeaveRequest(raw) : null),
    [raw],
  )
  return { request, isLoading: query.isLoading, error: query.error }
}

export interface LeaveTypeListParams {
  page: number // 1-based
  pageSize: number
  status: LeaveTypeStatus | "all"
  search: string
}

export function useLeaveTypeListQuery(
  orgId: string,
  { page, pageSize, status, search }: LeaveTypeListParams,
) {
  const trimmed = search.trim()
  const query = useListLeaveTypes(
    orgId,
    {
      page,
      pageSize,
      status: status === "all" ? undefined : status,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeLeaveType(item))
        : NO_TYPES,
    [responseData],
  )

  return {
    leaveTypes: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useLeaveType(orgId: string, leaveTypeId: string) {
  const query = useGetLeaveType(orgId, leaveTypeId, {
    query: { enabled: Boolean(orgId) && Boolean(leaveTypeId) },
  })
  const raw = query.data?.data
  const leaveType = useMemo(
    () => (raw ? normalizeLeaveType(raw) : null),
    [raw],
  )
  return { leaveType, isLoading: query.isLoading, error: query.error }
}

export interface LeavePolicyListParams {
  page: number // 1-based
  pageSize: number
  leaveTypeId?: string
  search: string
}

export function useLeavePolicyListQuery(
  orgId: string,
  { page, pageSize, leaveTypeId, search }: LeavePolicyListParams,
) {
  const trimmed = search.trim()
  const query = useListLeavePolicies(
    orgId,
    {
      page,
      pageSize,
      leaveTypeId: leaveTypeId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeLeavePolicy(item))
        : NO_POLICIES,
    [responseData],
  )

  return {
    policies: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/**
 * Balances for one employee. `employeeId` is required by the server
 * (`LeaveBalanceOffsetListQuerySchema`); without it the query stays
 * disabled and the caller shows its empty state. There is no "my
 * employee" endpoint in v1, so "mine" cannot resolve to an id here —
 * see the PR body open question.
 */
export function useLeaveBalancesQuery(
  orgId: string,
  params: { employeeId?: string | null },
  options?: { enabled?: boolean },
) {
  const employeeId = params.employeeId ?? null
  const query = useListLeaveBalances(
    orgId,
    {
      page: 1,
      pageSize: 100,
      employeeId: employeeId ?? "",
    },
    {
      query: {
        placeholderData: keepPreviousData,
        enabled: (options?.enabled ?? true) && employeeId !== null,
      },
    },
  )
  const responseData = query.data?.data
  const balances = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeLeaveBalance(item))
        : NO_BALANCES,
    [responseData],
  )
  return {
    balances,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useLeaveLedgerQuery(
  orgId: string,
  params: {
    page: number
    pageSize: number
    employeeId?: string
    leaveTypeId?: string
    leaveRequestId?: string
  },
) {
  const query = useListLeaveLedger(orgId, params, {
    query: { placeholderData: keepPreviousData },
  })
  const responseData = query.data?.data
  const entries = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeLeaveLedgerEntry(item))
        : NO_LEDGER,
    [responseData],
  )
  return {
    entries,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

const TEAM_CALENDAR_PAGE_SIZE = 100

/**
 * Team calendar, derived client-side: APPROVED requests overlapping
 * the range, one entry per working date. The working dates come from
 * the day-count preview (the server's holiday / weekly-off resolver),
 * so weekends and holidays never appear as leave days. Employee names
 * resolve through the employee options page; unknown ids stay null
 * and the view falls back to its unknown-employee copy.
 */
export function useTeamCalendarQuery(
  orgId: string,
  params: { from: string; to: string },
) {
  const { getEmployeeName } = useEmployeeNames(orgId)
  const query = useQuery({
    queryKey: [
      ...getListLeaveRequestsQueryKey(orgId),
      "team-calendar",
      { from: params.from, to: params.to },
    ],
    queryFn: async ({ signal }) => {
      const requests: LeaveRequestDto[] = []
      let page = 1
      let total = Number.POSITIVE_INFINITY
      while (requests.length < total) {
        const res = await listLeaveRequests(
          orgId,
          {
            page,
            pageSize: TEAM_CALENDAR_PAGE_SIZE,
            status: "APPROVED",
            startDateFrom: params.from,
            startDateTo: params.to,
          },
          { signal },
        )
        total = res.data.total
        requests.push(...res.data.items.map((item) => normalizeLeaveRequest(item)))
        page += 1
      }
      const entries: TeamCalendarEntryDto[] = []
      for (const request of requests) {
        const preview = await previewLeaveDayCount(
          orgId,
          {
            employeeId: request.employeeId,
            leaveTypeId: request.leaveTypeId,
            startDate: request.startDate,
            endDate: request.endDate,
            startHalfDay: request.startHalfDay,
            endHalfDay: request.endHalfDay,
          },
          { signal },
        )
        for (const date of preview.data.workingDates) {
          if (date < params.from || date > params.to) continue
          const halfDay =
            (date === request.startDate && request.startHalfDay) ||
            (date === request.endDate && request.endHalfDay)
          entries.push({
            date,
            employeeId: request.employeeId,
            employeeName: getEmployeeName(request.employeeId),
            leaveTypeId: request.leaveTypeId,
            leaveRequestId: request.id,
            status: request.status,
            halfDay,
          })
        }
      }
      entries.sort((a, b) =>
        a.date === b.date
          ? a.employeeId.localeCompare(b.employeeId)
          : a.date.localeCompare(b.date),
      )
      return entries
    },
    enabled: Boolean(orgId),
    placeholderData: keepPreviousData,
  })

  return {
    entries: query.data ?? NO_CALENDAR,
    from: params.from,
    to: params.to,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/**
 * Live day count for the request form. Returns null while the dates are
 * incomplete or invalid — the form then shows its loading / unavailable
 * state, never a client-side count.
 *
 * NOTE: the generated `usePreviewLeaveDayCount` is a mutation hook
 * (Orval generates a mutation for this POST read), so the live count is
 * driven here with `useQuery` over the plain `previewLeaveDayCount`
 * function instead — same pattern as `useTeamCalendarQuery`.
 * The query key is local to this file: the generated client has no
 * preview query-key helper (there is no GET preview endpoint).
 */
export function useLeaveDayCountPreview(
  orgId: string,
  params: PreviewLeaveDayCountInput | null,
) {
  const query = useQuery({
    queryKey: ["leave-day-count-preview", orgId, params],
    queryFn: async ({ signal }) =>
      previewLeaveDayCount(
        orgId,
        params as PreviewLeaveDayCountInput,
        { signal },
      ),
    enabled: Boolean(orgId) && params !== null,
  })
  return {
    daysHalfUnits: query.data?.data.daysHalfUnits ?? null,
    workingDates: query.data?.data.workingDates ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useLeaveAbilities(orgId: string): LeaveAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canListRequests: false,
        canCreateRequest: false,
        canReadRequest: false,
        canUpdateRequest: false,
        canApproveRequest: false,
        canReadAllRequests: false,
        canListTypes: false,
        canCreateType: false,
        canReadType: false,
        canUpdateType: false,
        canDeleteType: false,
        canAdjustLedger: false,
        canReadSensitive: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveLeaveAbilities(s)
  }, [snapshot])
}

const LEAVE_TYPE_OPTIONS_PAGE_SIZE = 20

/**
 * Leave types as an async combobox source (request form type picker).
 * Offset-paginated over `listLeaveTypes` — there is no server options
 * endpoint. Mirrors the employee manager-options source: debounced
 * search, nothing fetched until the list is first opened. Names follow
 * the UI locale (`nameAr` for Arabic, `nameEn` otherwise).
 */
export function useLeaveTypeOptions(orgId: string): AsyncOptionsSource {
  const { i18n } = useTranslation("leave")
  const locale = i18n.language.startsWith("ar") ? "ar" : "en"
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
      ...getListLeaveTypesQueryKey(orgId),
      "leave-type-options",
      { search: committed, locale },
    ],
    queryFn: async ({ pageParam, signal }) => {
      // No generated leave-type options endpoint exists: page
      // `listLeaveTypes` and map each type to `{ id, name }` here,
      // with the display name in the UI locale.
      const res = await listLeaveTypes(
        orgId,
        {
          page: pageParam,
          pageSize: LEAVE_TYPE_OPTIONS_PAGE_SIZE,
          search: committed || undefined,
        },
        { signal },
      )
      return {
        ...res.data,
        items: res.data.items.map((item) => ({
          id: item.id,
          name: locale === "ar" ? item.nameAr : item.nameEn,
        })),
      }
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.pageSize < lastPage.total
        ? lastPage.page + 1
        : undefined,
    enabled: Boolean(orgId) && open,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })

  const options = useMemo(() => {
    const byId = new Map<string, ComboboxOption>()
    for (const page of query.data?.pages ?? []) {
      for (const item of page.items) {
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

/**
 * Leave-type display names in the UI locale. First page only; a type
 * outside it falls back to the `unknownType` copy.
 */
export function useLeaveTypeNames(orgId: string): {
  getLeaveTypeName: (leaveTypeId: string) => string | null
} {
  const { i18n } = useTranslation("leave")
  const localeAr = i18n.language.startsWith("ar")
  const query = useListLeaveTypes(
    orgId,
    { page: 1, pageSize: 100 },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, localeAr ? item.nameAr : item.nameEn)
    }
    return map
  }, [query.data, localeAr])
  const getLeaveTypeName = useCallback(
    (leaveTypeId: string) => byId.get(leaveTypeId) ?? null,
    [byId],
  )
  return { getLeaveTypeName }
}

/**
 * Employee display names (list/detail/calendar employee columns).
 * First options page only; an employee outside it falls back to the
 * `unknownEmployee` copy. Same pattern as the employee module's
 * `useEmployeeNames`.
 */
export function useEmployeeNames(orgId: string): {
  getEmployeeName: (employeeId: string) => string | null
} {
  const query = useEmployeeOptions(
    orgId,
    { limit: EMPLOYEE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getEmployeeName = useCallback(
    (employeeId: string) => byId.get(employeeId) ?? null,
    [byId],
  )
  return { getEmployeeName }
}

/* ------------------------------- mutations ------------------------------- */

function useInvalidateLeave(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (leaveRequestId?: string, leaveTypeId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListLeaveRequestsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListLeaveTypesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListLeavePoliciesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListLeaveBalancesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListLeaveLedgerQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: [...getListLeaveRequestsQueryKey(orgId), "team-calendar"],
        }),
        leaveRequestId
          ? queryClient.invalidateQueries({
              queryKey: getGetLeaveRequestQueryKey(orgId, leaveRequestId),
            })
          : Promise.resolve(),
        leaveTypeId
          ? queryClient.invalidateQueries({
              queryKey: getGetLeaveTypeQueryKey(orgId, leaveTypeId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateLeaveRequestMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useCreateLeaveRequest({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, requestId, data })` */
export function useUpdateLeaveRequestMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useUpdateLeaveRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.requestId),
    },
  })
}

/** `mutateAsync({ orgId, requestId })` */
export function useSubmitLeaveRequestMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useSubmitLeaveRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.requestId),
    },
  })
}

/**
 * `mutateAsync({ orgId, requestId, data: { decision, note? } })`.
 * Covers approve AND reject: `decision: "APPROVED"` approves,
 * `decision: "REJECTED"` rejects (D-LVE-8: a rejection logs
 * `hr_leave_request.updated`, there is no `rejected` event).
 */
export function useDecideLeaveRequestMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useDecideLeaveRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.requestId),
    },
  })
}

/** `mutateAsync({ orgId, requestId })` */
export function useCancelLeaveRequestMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useCancelLeaveRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.requestId),
    },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateLeaveTypeMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useCreateLeaveType({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, typeId, data })` */
export function useUpdateLeaveTypeMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useUpdateLeaveType({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.typeId),
    },
  })
}

/** `mutateAsync({ orgId, typeId })` */
export function useDeleteLeaveTypeMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useDeleteLeaveType({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateLeavePolicyMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useCreateLeavePolicy({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, policyId, data })` */
export function useUpdateLeavePolicyMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useUpdateLeavePolicy({
    mutation: {
      onSuccess: () => invalidate(),
    },
  })
}

/** `mutateAsync({ orgId, policyId })` */
export function useDeleteLeavePolicyMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useDeleteLeavePolicy({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useAdjustLeaveLedgerMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useAdjustLeaveLedger({ mutation: { onSuccess: () => invalidate() } })
}

/**
 * `mutateAsync({ orgId, data: { period, employeeIds?, limit? } })`.
 * The run reports processed / created / skipped plus a per-reason
 * tally of why each skipped employee produced no accrual row (#1571);
 * the Balances tab renders that tally (#1791).
 */
export function useRunLeaveAccrualMutation(orgId: string) {
  const invalidate = useInvalidateLeave(orgId)
  return useRunLeaveAccrual({ mutation: { onSuccess: () => invalidate() } })
}
