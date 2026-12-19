/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 */
import { useCallback, useMemo } from "react"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import type {
  PermissionSnapshot,
  PermissionStatement,
} from "@avuny/contracts"
import { EMPLOYEE_OPTION_MAX_LIMIT } from "@avuny/contracts"

import {
  getEmployeeListQueryKey,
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
  nationalId?: string | null
  birthDate?: string | null
  hireDate?: string | null
  terminationDate?: string | null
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
    firstNameAr: data.firstNameAr ?? "",
    lastNameAr: data.lastNameAr ?? "",
    nationalId: data.nationalId ?? null,
    birthDate: data.birthDate ?? null,
    hireDate: data.hireDate ?? "",
    terminationDate: data.terminationDate ?? null,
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
    firstNameAr: data.firstNameAr ?? "",
    lastNameAr: data.lastNameAr ?? "",
    hireDate: data.hireDate ?? "",
    terminationDate: data.terminationDate ?? null,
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
    refetch: query.refetch,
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

/**
 * Employees as an async combobox source. The shared picker source lives
 * in lib/options (#1478); re-exported here under both names so the
 * manager picker and admin HR forms consume the one pager.
 */
export { useEmployeeOptionsSource } from "../lib/options/use-employee-options-source.js"
export { useEmployeeOptionsSource as useEmployeeManagerOptions } from "../lib/options/use-employee-options-source.js"

/**
 * Employee display names (list/detail manager columns). First options page
 * only; a manager outside it falls back to the `unknownManager` copy.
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
