/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 *
 * Generated hook names follow Orval's pattern from the employee client
 * (operationId `listDepartments` → `useListDepartments` /
 * `getListDepartmentsQueryKey` / plain `listDepartments`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query"
import type { QueryKey } from "@tanstack/react-query"
import type {
  PermissionSnapshot,
  PermissionStatement,
} from "@avuny/contracts"
import { EMPLOYEE_OPTION_MAX_LIMIT } from "@avuny/contracts"
import {
  ORG_CHART_MAX_DEPTH,
  ORG_STRUCTURE_OPTION_MAX_LIMIT,
} from "@avuny/contracts/org-structure"
import type {
  AsyncOptionsSource,
  ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  branchOptions,
  departmentOptions,
  employeeOptions,
  getBranchOptionsQueryKey,
  getDepartmentOptionsQueryKey,
  getEmployeeOptionsQueryKey,
  getGetBranchQueryKey,
  getGetDepartmentQueryKey,
  getGetGradeQueryKey,
  getGetMySidebarQueryKey,
  getGetOrgChartQueryKey,
  getGetPositionQueryKey,
  getGradeOptionsQueryKey,
  getListBranchesQueryKey,
  getListDepartmentsQueryKey,
  getListGradesQueryKey,
  getListPositionsQueryKey,
  getPositionOptionsQueryKey,
  gradeOptions,
  positionOptions,
  useBranchOptions,
  useCreateBranch,
  useCreateDepartment,
  useCreateGrade,
  useCreatePosition,
  useDeleteBranch,
  useDeleteDepartment,
  useDeleteGrade,
  useDeletePosition,
  useDepartmentOptions,
  useEmployeeOptions,
  useGetBranch,
  useGetDepartment,
  useGetGrade,
  useGetMyPermissions,
  useGetMySidebar,
  useGetOrgChart,
  useGetPosition,
  useGradeOptions,
  useListBranches,
  useListDepartments,
  useListGrades,
  useListPositions,
  usePositionOptions,
  useUpdateBranch,
  useUpdateDepartment,
  useUpdateGrade,
  useUpdatePosition,
} from "@/api"

import {
  deriveBranchAbilities,
  deriveDepartmentAbilities,
  deriveGradeAbilities,
  deriveOrgStructureAbilities,
  derivePositionAbilities,
} from "./lib/org-structure-permissions.js"
import type {
  BranchDto,
  BranchListItemDto,
  DepartmentDto,
  DepartmentListItemDto,
  GradeDto,
  GradeListItemDto,
  OrgChartDepartmentNode,
  OrgChartEmployeeNode,
  OrgChartResponse,
  OrgStructureAbilities,
  OrgStructureScope,
  OrgStructureStatus,
  PositionDto,
  PositionListItemDto,
  ResourceAbilities,
} from "./types.js"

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

export type RawDepartment = {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr?: string | null
  nameTranslations?: Record<string, string> | null
  parentId?: string | null
  headEmployeeId?: string | null
  status: OrgStructureStatus
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeDepartment(data: RawDepartment): DepartmentDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    // Backend: nameAr is z.string(), never null — default "" only for a
    // malformed payload, never a real value.
    nameEn: data.nameEn,
    nameAr: data.nameAr ?? "",
    nameTranslations: data.nameTranslations ?? {},
    parentId: data.parentId ?? null,
    headEmployeeId: data.headEmployeeId ?? null,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawDepartmentListItem = RawDepartment

export function normalizeDepartmentListItem(
  data: RawDepartmentListItem,
): DepartmentListItemDto {
  return normalizeDepartment(data)
}

export type RawPosition = {
  id: string
  orgId: string
  code: string
  titleEn: string
  titleAr?: string | null
  departmentId?: string | null
  gradeId?: string | null
  headcountPlanned?: number | null
  vacancyCount?: number | null
  headcountExceeded?: boolean
  status: OrgStructureStatus
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizePosition(data: RawPosition): PositionDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    titleEn: data.titleEn,
    // Backend: titleAr is z.string(), never null — default "" only for a
    // malformed payload, never a real value.
    titleAr: data.titleAr ?? "",
    departmentId: data.departmentId ?? null,
    gradeId: data.gradeId ?? null,
    headcountPlanned: data.headcountPlanned ?? null,
    vacancyCount: data.vacancyCount ?? null,
    headcountExceeded: data.headcountExceeded ?? false,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawPositionListItem = RawPosition

export function normalizePositionListItem(
  data: RawPositionListItem,
): PositionListItemDto {
  // The list item is the DTO: vacancyCount/headcountExceeded already
  // ride on it, so there is nothing extra to attach.
  return normalizePosition(data)
}

export type RawBranch = {
  id: string
  orgId: string
  code: string
  name: string
  address?: string | null
  status: OrgStructureStatus
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeBranch(data: RawBranch): BranchDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    name: data.name,
    address: data.address ?? null,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawBranchListItem = RawBranch

export function normalizeBranchListItem(
  data: RawBranchListItem,
): BranchListItemDto {
  return normalizeBranch(data)
}

export type RawGrade = {
  id: string
  orgId: string
  code: string
  name: string
  rank: number
  salaryBandMin?: number | null
  salaryBandMax?: number | null
  status: OrgStructureStatus
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

/**
 * The grade salary band is sensitive: it is only ever present on the
 * single-record read, and only for callers with `read_sensitive:hr-grade`.
 * The list DTO omits it entirely.
 */
export function normalizeGrade(data: RawGrade): GradeDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    name: data.name,
    rank: data.rank,
    salaryBandMin: data.salaryBandMin ?? null,
    salaryBandMax: data.salaryBandMax ?? null,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawGradeListItem = Omit<RawGrade, "salaryBandMin" | "salaryBandMax">

export function normalizeGradeListItem(
  data: RawGradeListItem,
): GradeListItemDto {
  // The list DTO omits the salary band entirely — strip the keys, do not
  // null them, so a list item never carries salary values at all.
  const { salaryBandMin: _min, salaryBandMax: _max, ...list } =
    normalizeGrade(data as RawGrade)
  return list
}

export type RawOrgChartEmployeeNode = {
  id: string
  code: string
  name: string
  positionId?: string | null
  positionTitle?: string | null
  managerId?: string | null
  reports?: RawOrgChartEmployeeNode[]
}

export function normalizeOrgChartEmployeeNode(
  data: RawOrgChartEmployeeNode,
): OrgChartEmployeeNode {
  return {
    id: data.id,
    code: data.code,
    name: data.name,
    positionId: data.positionId ?? null,
    positionTitle: data.positionTitle ?? null,
    managerId: data.managerId ?? null,
    reports: (data.reports ?? []).map(normalizeOrgChartEmployeeNode),
  }
}

export type RawOrgChartDepartmentNode = {
  id: string
  code: string
  nameEn: string
  nameAr: string
  headEmployee?: { id: string; name: string } | null
  children?: RawOrgChartDepartmentNode[]
  employees?: RawOrgChartEmployeeNode[]
}

export function normalizeOrgChartDepartmentNode(
  data: RawOrgChartDepartmentNode,
): OrgChartDepartmentNode {
  return {
    id: data.id,
    code: data.code,
    nameEn: data.nameEn,
    nameAr: data.nameAr,
    headEmployee: data.headEmployee ?? null,
    children: (data.children ?? []).map(normalizeOrgChartDepartmentNode),
    employees: (data.employees ?? []).map(normalizeOrgChartEmployeeNode),
  }
}

export type RawOrgChart = {
  departments: RawOrgChartDepartmentNode[]
  unassignedEmployees: RawOrgChartEmployeeNode[]
  depth: number
  depthCap: number
  truncated?: boolean
}

export function normalizeOrgChart(data: RawOrgChart): OrgChartResponse {
  return {
    departments: data.departments.map(normalizeOrgChartDepartmentNode),
    unassignedEmployees: data.unassignedEmployees.map(
      normalizeOrgChartEmployeeNode,
    ),
    depth: data.depth,
    // The server's depthCap is the literal ORG_CHART_MAX_DEPTH (10) by
    // contract — the response schema types it as that literal, not number.
    depthCap: ORG_CHART_MAX_DEPTH,
    truncated: data.truncated ?? false,
  }
}

/* -------------------------------- queries -------------------------------- */

export interface OrgListParams {
  page: number // 1-based
  pageSize: number
  scope: OrgStructureScope
  search: string
}

const NO_DEPARTMENTS: DepartmentListItemDto[] = []
const NO_POSITIONS: PositionListItemDto[] = []
const NO_BRANCHES: BranchListItemDto[] = []
const NO_GRADES: GradeListItemDto[] = []

export function useDepartmentListQuery(
  orgId: string,
  { page, pageSize, scope, search }: OrgListParams,
) {
  const trimmed = search.trim()
  const query = useListDepartments(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeDepartmentListItem(item as unknown as RawDepartmentListItem),
          )
        : NO_DEPARTMENTS,
    [responseData],
  )
  return {
    departments: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useDepartment(orgId: string, departmentId: string) {
  const query = useGetDepartment(orgId, departmentId, {
    query: { enabled: Boolean(orgId) && Boolean(departmentId) },
  })
  const raw = query.data?.data
  const department = useMemo(
    () => (raw ? normalizeDepartment(raw as unknown as RawDepartment) : null),
    [raw],
  )
  return { department, isLoading: query.isLoading, error: query.error }
}

export function usePositionListQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    search,
    departmentId,
    gradeId,
  }: OrgListParams & { departmentId?: string; gradeId?: string },
) {
  const trimmed = search.trim()
  const query = useListPositions(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      departmentId: departmentId || undefined,
      gradeId: gradeId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizePositionListItem(item as unknown as RawPositionListItem),
          )
        : NO_POSITIONS,
    [responseData],
  )
  return {
    positions: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function usePosition(orgId: string, positionId: string) {
  const query = useGetPosition(orgId, positionId, {
    query: { enabled: Boolean(orgId) && Boolean(positionId) },
  })
  const raw = query.data?.data
  const position = useMemo(
    () => (raw ? normalizePosition(raw as unknown as RawPosition) : null),
    [raw],
  )
  return { position, isLoading: query.isLoading, error: query.error }
}

export function useBranchListQuery(
  orgId: string,
  { page, pageSize, scope, search }: OrgListParams,
) {
  const trimmed = search.trim()
  const query = useListBranches(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeBranchListItem(item as unknown as RawBranchListItem),
          )
        : NO_BRANCHES,
    [responseData],
  )
  return {
    branches: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useBranch(orgId: string, branchId: string) {
  const query = useGetBranch(orgId, branchId, {
    query: { enabled: Boolean(orgId) && Boolean(branchId) },
  })
  const raw = query.data?.data
  const branch = useMemo(
    () => (raw ? normalizeBranch(raw as unknown as RawBranch) : null),
    [raw],
  )
  return { branch, isLoading: query.isLoading, error: query.error }
}

export function useGradeListQuery(
  orgId: string,
  { page, pageSize, scope, search }: OrgListParams,
) {
  const trimmed = search.trim()
  const query = useListGrades(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeGradeListItem(item as unknown as RawGradeListItem),
          )
        : NO_GRADES,
    [responseData],
  )
  return {
    grades: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useGrade(orgId: string, gradeId: string) {
  const query = useGetGrade(orgId, gradeId, {
    query: { enabled: Boolean(orgId) && Boolean(gradeId) },
  })
  const raw = query.data?.data
  const grade = useMemo(
    () => (raw ? normalizeGrade(raw as unknown as RawGrade) : null),
    [raw],
  )
  return { grade, isLoading: query.isLoading, error: query.error }
}

/** The org chart: tree nodes, depth, and whether the depth cap truncated it. */
export function useOrgChart(orgId: string) {
  const query = useGetOrgChart(orgId, {
    query: { enabled: Boolean(orgId) },
  })
  const raw = query.data?.data
  const chart = useMemo(
    () => (raw ? normalizeOrgChart(raw as unknown as RawOrgChart) : null),
    [raw],
  )
  return { chart, isLoading: query.isLoading, error: query.error }
}

/* ------------------------------- abilities ------------------------------- */

/** What the signed-in user may do; used ONLY to show/hide UI. */
function useOrgAbilities(
  orgId: string,
  derive: (snapshot: PermissionSnapshot) => ResourceAbilities,
): ResourceAbilities {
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
        canReadSensitive: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return derive(s)
  }, [snapshot, derive])
}

export function useDepartmentAbilities(orgId: string): ResourceAbilities {
  return useOrgAbilities(orgId, deriveDepartmentAbilities)
}

export function usePositionAbilities(orgId: string): ResourceAbilities {
  return useOrgAbilities(orgId, derivePositionAbilities)
}

export function useBranchAbilities(orgId: string): ResourceAbilities {
  return useOrgAbilities(orgId, deriveBranchAbilities)
}

export function useGradeAbilities(orgId: string): ResourceAbilities {
  return useOrgAbilities(orgId, deriveGradeAbilities)
}

export function useOrgStructureAbilities(orgId: string): OrgStructureAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      const none: ResourceAbilities = {
        canList: false,
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canDelete: false,
        canReadSensitive: false,
      }
      return { department: none, position: none, branch: none, grade: none }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveOrgStructureAbilities(s)
  }, [snapshot])
}

/**
 * Whether the HR module shows in the sidebar (enabled + permitted),
 * derived from the server-provided sidebar: an `hr` heading is present
 * only when hr_core is enabled AND the user holds at least one HR
 * permission. Cosmetic only — the server enforces everything.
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

/* --------------------------- async option sources -------------------------- */

const ORG_OPTIONS_PAGE_SIZE = 20

type OptionsPage = {
  items: { id: string; name: string }[]
  nextCursor: string | null
}

type OptionsFetcher = (
  orgId: string,
  params: { limit?: number; cursor?: string; search?: string },
  options?: { signal?: AbortSignal },
) => Promise<{ data: OptionsPage }>

/**
 * Shared body for the per-resource option sources below. The employee
 * module duplicates this body per source (`useEmployeeManagerOptions`);
 * here it is factored out once so the five sources stay identical — the
 * behavior (debounced search, nothing fetched until the list is first
 * opened, cursor pagination, deduped options) is the same.
 */
function useCursorOptionsSource(
  orgId: string,
  fetcher: OptionsFetcher,
  queryKeyBase: QueryKey,
  suffix: string,
): AsyncOptionsSource {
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
    queryKey: [...queryKeyBase, suffix, { search: committed }],
    queryFn: async ({ pageParam, signal }) => {
      const res = await fetcher(
        orgId,
        {
          limit: ORG_OPTIONS_PAGE_SIZE,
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

/** Departments as an async combobox source (parent-department picker). */
export function useDepartmentOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    departmentOptions,
    getDepartmentOptionsQueryKey(orgId),
    "department-options",
  )
}

/** Positions as an async combobox source. */
export function usePositionOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    positionOptions,
    getPositionOptionsQueryKey(orgId),
    "position-options",
  )
}

/** Branches as an async combobox source. */
export function useBranchOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    branchOptions,
    getBranchOptionsQueryKey(orgId),
    "branch-options",
  )
}

/** Grades as an async combobox source (position grade picker). */
export function useGradeOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    gradeOptions,
    getGradeOptionsQueryKey(orgId),
    "grade-options",
  )
}

/**
 * Employees as an async combobox source (department head picker). Same
 * shape as the employee module's manager source, implemented here so this
 * feature never imports another feature's API file.
 */
export function useHeadEmployeeOptionsSource(
  orgId: string,
): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    employeeOptions,
    getEmployeeOptionsQueryKey(orgId),
    "head-employee-options",
  )
}

/* ------------------------------ display names ------------------------------ */

/** Department display names (list/detail parent columns). First options page only. */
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

/** Grade display names. First options page only. */
export function useGradeNames(orgId: string): {
  getGradeName: (gradeId: string) => string | null
} {
  const query = useGradeOptions(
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
  const getGradeName = useCallback(
    (gradeId: string) => byId.get(gradeId) ?? null,
    [byId],
  )
  return { getGradeName }
}

/** Employee display names (department head columns). First options page only. */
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

function useInvalidateDepartments(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (departmentId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListDepartmentsQueryKey(orgId),
        }),
        departmentId
          ? queryClient.invalidateQueries({
              queryKey: getGetDepartmentQueryKey(orgId, departmentId),
            })
          : Promise.resolve(),
        // Department edits change the org chart too.
        queryClient.invalidateQueries({
          queryKey: getGetOrgChartQueryKey(orgId),
        }),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidatePositions(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (positionId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListPositionsQueryKey(orgId),
        }),
        positionId
          ? queryClient.invalidateQueries({
              queryKey: getGetPositionQueryKey(orgId, positionId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateBranches(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (branchId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListBranchesQueryKey(orgId),
        }),
        branchId
          ? queryClient.invalidateQueries({
              queryKey: getGetBranchQueryKey(orgId, branchId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateGrades(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (gradeId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListGradesQueryKey(orgId),
        }),
        gradeId
          ? queryClient.invalidateQueries({
              queryKey: getGetGradeQueryKey(orgId, gradeId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateDepartmentMutation(orgId: string) {
  const invalidate = useInvalidateDepartments(orgId)
  return useCreateDepartment({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, departmentId, data })` */
export function useUpdateDepartmentMutation(orgId: string) {
  const invalidate = useInvalidateDepartments(orgId)
  return useUpdateDepartment({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.departmentId) },
  })
}

/** `mutateAsync({ orgId, departmentId })` */
export function useDeleteDepartmentMutation(orgId: string) {
  const invalidate = useInvalidateDepartments(orgId)
  return useDeleteDepartment({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useCreatePositionMutation(orgId: string) {
  const invalidate = useInvalidatePositions(orgId)
  return useCreatePosition({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, positionId, data })` */
export function useUpdatePositionMutation(orgId: string) {
  const invalidate = useInvalidatePositions(orgId)
  return useUpdatePosition({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.positionId) },
  })
}

/** `mutateAsync({ orgId, positionId })` */
export function useDeletePositionMutation(orgId: string) {
  const invalidate = useInvalidatePositions(orgId)
  return useDeletePosition({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateBranchMutation(orgId: string) {
  const invalidate = useInvalidateBranches(orgId)
  return useCreateBranch({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, branchId, data })` */
export function useUpdateBranchMutation(orgId: string) {
  const invalidate = useInvalidateBranches(orgId)
  return useUpdateBranch({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.branchId) },
  })
}

/** `mutateAsync({ orgId, branchId })` */
export function useDeleteBranchMutation(orgId: string) {
  const invalidate = useInvalidateBranches(orgId)
  return useDeleteBranch({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateGradeMutation(orgId: string) {
  const invalidate = useInvalidateGrades(orgId)
  return useCreateGrade({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, gradeId, data })` */
export function useUpdateGradeMutation(orgId: string) {
  const invalidate = useInvalidateGrades(orgId)
  return useUpdateGrade({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.gradeId) },
  })
}

/** `mutateAsync({ orgId, gradeId })` */
export function useDeleteGradeMutation(orgId: string) {
  const invalidate = useInvalidateGrades(orgId)
  return useDeleteGrade({ mutation: { onSuccess: () => invalidate() } })
}
