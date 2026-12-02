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
  employeeOptions,
  getEmployeeListQueryKey,
  getEmployeeOptionsQueryKey,
  getGetEmployeeQueryKey,
  getGetMySidebarQueryKey,
  useCreateEmployee,
  useDeleteEmployee,
  useEmployeeList,
  useEmployeeOptions,
  useGetEmployee,
  useGetMyPermissions,
  useGetMySidebar,
  useTerminateEmployee,
  useUpdateEmployee,
} from "@/api"

import { deriveEmployeeAbilities } from "./lib/employee-permissions.js"
import type {
  EmployeeAbilities,
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeScope,
  EmployeeStatus,
} from "./types.js"

const NO_EMPLOYEES: EmployeeListItemDto[] = []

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

export type RawEmployee = {
  id: string
  orgId: string
  code: string
  status: EmployeeStatus
  firstNameEn: string
  lastNameEn: string
  firstNameAr?: string | null
  lastNameAr?: string | null
  email?: string | null
  phone?: string | null
  nationalId?: string | null
  birthDate?: string | null
  hireDate?: string | null
  terminationDate?: string | null
  terminationReason?: string | null
  departmentId?: string | null
  positionId?: string | null
  branchId?: string | null
  managerId?: string | null
  userId?: string | null
  partyId?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeEmployee(data: RawEmployee): EmployeeDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    status: data.status,
    firstNameEn: data.firstNameEn,
    lastNameEn: data.lastNameEn,
    firstNameAr: data.firstNameAr ?? null,
    lastNameAr: data.lastNameAr ?? null,
    email: data.email ?? null,
    phone: data.phone ?? null,
    nationalId: data.nationalId ?? null,
    birthDate: data.birthDate ?? null,
    hireDate: data.hireDate ?? null,
    terminationDate: data.terminationDate ?? null,
    terminationReason: data.terminationReason ?? null,
    departmentId: data.departmentId ?? null,
    positionId: data.positionId ?? null,
    branchId: data.branchId ?? null,
    managerId: data.managerId ?? null,
    userId: data.userId ?? null,
    partyId: data.partyId ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

/** The list DTO omits sensitive fields entirely (D-EMP-3). */
export type RawEmployeeListItem = Omit<RawEmployee, "nationalId" | "birthDate">

export function normalizeEmployeeListItem(
  data: RawEmployeeListItem,
): EmployeeListItemDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    status: data.status,
    firstNameEn: data.firstNameEn,
    lastNameEn: data.lastNameEn,
    firstNameAr: data.firstNameAr ?? null,
    lastNameAr: data.lastNameAr ?? null,
    email: data.email ?? null,
    phone: data.phone ?? null,
    hireDate: data.hireDate ?? null,
    terminationDate: data.terminationDate ?? null,
    terminationReason: data.terminationReason ?? null,
    departmentId: data.departmentId ?? null,
    positionId: data.positionId ?? null,
    branchId: data.branchId ?? null,
    managerId: data.managerId ?? null,
    userId: data.userId ?? null,
    partyId: data.partyId ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

/* -------------------------------- queries -------------------------------- */

export interface EmployeeListParams {
  page: number // 1-based
  pageSize: number
  scope: EmployeeScope
  search: string
  departmentId?: string
  branchId?: string
}

export function useEmployeeListQuery(
  orgId: string,
  { page, pageSize, scope, search, departmentId, branchId }: EmployeeListParams,
) {
  const trimmed = search.trim()
  const query = useEmployeeList(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      departmentId: departmentId || undefined,
      branchId: branchId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeEmployeeListItem(item as unknown as RawEmployeeListItem),
          )
        : NO_EMPLOYEES,
    [responseData],
  )

  return {
    employees: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useEmployee(orgId: string, employeeId: string) {
  const query = useGetEmployee(orgId, employeeId, {
    query: { enabled: Boolean(orgId) && Boolean(employeeId) },
  })
  const raw = query.data?.data
  const employee = useMemo(
    () => (raw ? normalizeEmployee(raw as unknown as RawEmployee) : null),
    [raw],
  )
  return { employee, isLoading: query.isLoading, error: query.error }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useEmployeeAbilities(orgId: string): EmployeeAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canList: false,
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canDelete: false,
        canTerminate: false,
        canReadSensitive: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveEmployeeAbilities(s)
  }, [snapshot])
}

/**
 * Whether the HR module shows in the sidebar (enabled + permitted),
 * derived from the server-provided sidebar: an `hr` heading is present only
 * when hr_core is enabled AND the user holds at least one HR permission.
 * There is no module-state endpoint in the web API; replace this derivation
 * if one lands. Cosmetic only — the server enforces everything.
 */
export function useHrVisible(orgId: string): {
  hrVisible: boolean
  isLoading: boolean
} {
  const query = useGetMySidebar(orgId, {
    query: { queryKey: getGetMySidebarQueryKey(orgId) },
  })
  const headings = query.data?.data ?? []
  const hrVisible = headings.some((heading) => heading.name === "hr")
  return { hrVisible, isLoading: query.isLoading }
}

const EMPLOYEE_OPTIONS_PAGE_SIZE = 20
const EMPLOYEE_NAME_PAGE_SIZE = 50

/**
 * Employees as an async combobox source (manager picker). Cursor-paginated
 * employee options endpoint (option id = employee id). Mirrors the lead
 * member-options source: debounced search, nothing fetched until the list
 * is first opened.
 */
export function useEmployeeOptions(orgId: string): AsyncOptionsSource {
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
      ...getEmployeeOptionsQueryKey(orgId),
      "employee-manager-options",
      { search: committed },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await employeeOptions(
        orgId,
        {
          limit: EMPLOYEE_OPTIONS_PAGE_SIZE,
          cursor: pageParam,
          search: committed || undefined,
        },
        { signal },
      )
      return res.data
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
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
 * Employee display names (list/detail manager columns). First options page
 * only; a manager outside it falls back to the `unknownManager` copy.
 */
export function useEmployeeNames(orgId: string): {
  getEmployeeName: (employeeId: string) => string | null
} {
  const query = useEmployeeOptions(
    orgId,
    { limit: EMPLOYEE_NAME_PAGE_SIZE },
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

function useInvalidateEmployees(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (employeeId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getEmployeeListQueryKey(orgId),
        }),
        employeeId
          ? queryClient.invalidateQueries({
              queryKey: getGetEmployeeQueryKey(orgId, employeeId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateEmployeeMutation(orgId: string) {
  const invalidate = useInvalidateEmployees(orgId)
  return useCreateEmployee({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, employeeId, data })` */
export function useUpdateEmployeeMutation(orgId: string) {
  const invalidate = useInvalidateEmployees(orgId)
  return useUpdateEmployee({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.employeeId) },
  })
}

/** `mutateAsync({ orgId, employeeId })` */
export function useDeleteEmployeeMutation(orgId: string) {
  const invalidate = useInvalidateEmployees(orgId)
  return useDeleteEmployee({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, employeeId, data: { reason } })` */
export function useTerminateEmployeeMutation(orgId: string) {
  const invalidate = useInvalidateEmployees(orgId)
  return useTerminateEmployee({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.employeeId) },
  })
}
