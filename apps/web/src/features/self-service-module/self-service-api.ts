/**
 * The only file in this module that knows the shape of the generated API
 * client (`@/api`). Everything else consumes the normalized values returned here.
 *
 * RECONCILED (Bot-007, web, 2026-12-05): the operationIds, DTOs and field
 * names match `packages/contracts/src/self-service` exactly, and the
 * owning-module DTOs (leave / attendance / expenses) are the same shapes
 * the leave, attendance and expenses features already consume. The server
 * sends no denormalized names and no other employee's data (R4) — display
 * names come from the /me DTOs themselves. There is no employeeId in any
 * /me request (R1); no payslip or documents call exists in v1.
 * Section DTOs carry their own `employeeId` plus the owning page(s);
 * the home carries section KEYS only (contracts `MeHomeDto`).
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { PermissionSnapshot } from "@avuny/contracts"

import {
  getGetMeHomeQueryKey,
  getListMyAttendanceQueryKey,
  getListMyLeaveQueryKey,
  getGetMyProfileQueryKey,
  getGetMyProfileChangeRequestQueryKey,
  getListMyProfileChangeRequestsQueryKey,
  useClockInForMe,
  useClockOutForMe,
  useCreateMyLeaveRequest,
  useCreateProfileChangeRequest,
  useDecideProfileChangeRequest,
  useGetMeHome,
  useListMyAttendance,
  useListMyExpenses,
  useListMyLeave,
  useGetMyProfile,
  useGetMyPermissions,
  useGetMyProfileChangeRequest,
  useListMyProfileChangeRequests,
} from "@/api"
import { deriveSelfServiceAbilities } from "./lib/self-service-permissions.js"
import type {
  AttendanceRecordDto,
  ExpenseClaimDto,
  LeaveBalanceDto,
  LeaveRequestDto,
  MeAttendanceSectionDto,
  MeEmployeeSummaryDto,
  MeExpensesSectionDto,
  MeHomeDto,
  MeLeaveSectionDto,
  MeProfileDto,
  ProfileChangeRequestDto,
  SelfServiceAbilities,
} from "./types.js"

const NO_REQUESTS: LeaveRequestDto[] = []
const NO_BALANCES: LeaveBalanceDto[] = []
const NO_RECORDS: AttendanceRecordDto[] = []
const NO_CLAIMS: ExpenseClaimDto[] = []
const NO_CHANGE_REQUESTS: ProfileChangeRequestDto[] = []

/* ------------------------------ normalizers ------------------------------ */

/** The generated client already returns the contracts DTO shape. */
export type RawSelfServiceHome = MeHomeDto

export function normalizeSelfServiceHome(
  data: RawSelfServiceHome,
): MeHomeDto {
  return {
    linked: data.linked,
    employee: data.employee
      ? normalizeSelfServiceEmployeeSummary(data.employee)
      : null,
    sections: data.sections,
  }
}

export function normalizeSelfServiceEmployeeSummary(
  data: MeEmployeeSummaryDto,
): MeEmployeeSummaryDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    status: data.status,
    firstNameEn: data.firstNameEn,
    lastNameEn: data.lastNameEn,
    firstNameAr: data.firstNameAr,
    lastNameAr: data.lastNameAr,
    hireDate: data.hireDate,
    terminationDate: data.terminationDate,
    departmentId: data.departmentId,
    positionId: data.positionId,
    managerId: data.managerId,
    branchId: data.branchId,
    userId: data.userId,
    partyId: data.partyId,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export function normalizeSelfServiceLeave(
  data: MeLeaveSectionDto,
): MeLeaveSectionDto {
  return {
    employeeId: data.employeeId,
    requests: {
      items: data.requests.items,
      page: data.requests.page,
      pageSize: data.requests.pageSize,
      total: data.requests.total,
    },
    // Contracts `MeLeaveSectionDto.balances` is the list RESPONSE
    // (a page), not a bare array.
    balances: {
      items: data.balances.items,
      page: data.balances.page,
      pageSize: data.balances.pageSize,
      total: data.balances.total,
    },
  }
}

export function normalizeSelfServiceAttendance(
  data: MeAttendanceSectionDto,
): MeAttendanceSectionDto {
  return {
    employeeId: data.employeeId,
    records: {
      items: data.records.items,
      page: data.records.page,
      pageSize: data.records.pageSize,
      total: data.records.total,
    },
    openRecord: data.openRecord,
  }
}

export function normalizeSelfServiceExpenses(
  data: MeExpensesSectionDto,
): MeExpensesSectionDto {
  return {
    employeeId: data.employeeId,
    claims: {
      items: data.claims.items,
      page: data.claims.page,
      pageSize: data.claims.pageSize,
      total: data.claims.total,
    },
    // `balance` is required (non-null) on the contracts DTO; the
    // hook keeps a null-tolerant read for the off/unlinked empty
    // state (open item O-SS-7).
    balance: data.balance,
  }
}

export function normalizeSelfServiceProfile(
  data: MeProfileDto,
): MeProfileDto {
  return { employee: data.employee }
}

export function normalizeProfileChangeRequest(
  data: ProfileChangeRequestDto,
): ProfileChangeRequestDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    field: data.field,
    proposedValue: data.proposedValue,
    status: data.status,
    requestedBy: data.requestedBy,
    requestedByName: data.requestedByName,
    decidedBy: data.decidedBy,
    decidedByName: data.decidedByName,
    decidedAt: data.decidedAt,
    decisionNote: data.decisionNote,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

/* --------------------------------- queries -------------------------------- */

export function useSelfServiceHomeQuery(orgId: string) {
  const query = useGetMeHome(orgId)
  const home = query.data ? normalizeSelfServiceHome(query.data.data) : null
  return { ...query, home }
}

export function useSelfServiceLeaveQuery(orgId: string) {
  const query = useListMyLeave(orgId, { page: 1, pageSize: 20 })
  const data = query.data ? normalizeSelfServiceLeave(query.data.data) : null
  return {
    ...query,
    requests: data?.requests.items ?? NO_REQUESTS,
    requestsTotal: data?.requests.total ?? 0,
    balances: data?.balances.items ?? NO_BALANCES,
  }
}

export function useSelfServiceAttendanceQuery(orgId: string) {
  const query = useListMyAttendance(orgId, { page: 1, pageSize: 20 })
  const data = query.data
    ? normalizeSelfServiceAttendance(query.data.data)
    : null
  return {
    ...query,
    records: data?.records.items ?? NO_RECORDS,
    total: data?.records.total ?? 0,
    openRecord: data?.openRecord ?? null,
  }
}

export function useSelfServiceExpensesQuery(orgId: string) {
  const query = useListMyExpenses(orgId, { page: 1, pageSize: 20 })
  const data = query.data ? normalizeSelfServiceExpenses(query.data.data) : null
  return {
    ...query,
    claims: data?.claims.items ?? NO_CLAIMS,
    claimsTotal: data?.claims.total ?? 0,
    balance: data?.balance ?? null,
  }
}

export function useSelfServiceProfileQuery(orgId: string) {
  const query = useGetMyProfile(orgId)
  const profile = query.data
    ? normalizeSelfServiceProfile(query.data.data)
    : null
  return { ...query, profile }
}

export function useProfileChangeRequestsQuery(orgId: string) {
  const query = useListMyProfileChangeRequests(orgId, {
    page: 1,
    pageSize: 20,
  })
  const items = query.data
    ? query.data.data.items.map(normalizeProfileChangeRequest)
    : NO_CHANGE_REQUESTS
  return {
    ...query,
    requests: items,
    total: query.data?.data.total ?? 0,
  }
}

export function useProfileChangeRequestQuery(
  orgId: string,
  profileChangeRequestId: string,
) {
  const query = useGetMyProfileChangeRequest(orgId, profileChangeRequestId)
  const request = query.data
    ? normalizeProfileChangeRequest(query.data.data)
    : null
  return { ...query, request }
}

/* -------------------------------- mutations ------------------------------- */

export function useCreateSelfServiceLeaveRequestMutation(orgId: string) {
  const queryClient = useQueryClient()
  const mutation = useCreateMyLeaveRequest({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: getListMyLeaveQueryKey(orgId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetMeHomeQueryKey(orgId),
        })
      },
    },
  })
  return mutation
}

export function useClockInSelfServiceMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useClockInForMe({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: getListMyAttendanceQueryKey(orgId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetMeHomeQueryKey(orgId),
        })
      },
    },
  })
}

export function useClockOutSelfServiceMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useClockOutForMe({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: getListMyAttendanceQueryKey(orgId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetMeHomeQueryKey(orgId),
        })
      },
    },
  })
}

export function useCreateProfileChangeRequestMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useCreateProfileChangeRequest({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: getListMyProfileChangeRequestsQueryKey(orgId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetMeHomeQueryKey(orgId),
        })
      },
    },
  })
}

export function useDecideProfileChangeRequestMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useDecideProfileChangeRequest({
    mutation: {
      // Round 6: the detail page reads the single request through
      // useGetMyProfileChangeRequest, so deciding must invalidate
      // that query too — without it the detail view kept showing
      // the stale PENDING status after a successful approve (AC4).
      onSuccess: (_data, variables) => {
        void queryClient.invalidateQueries({
          queryKey: getListMyProfileChangeRequestsQueryKey(orgId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetMyProfileChangeRequestQueryKey(
            orgId,
            variables.id,
          ),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetMeHomeQueryKey(orgId),
        })
      },
    },
  })
}

/* ------------------------------- abilities -------------------------------- */

export function useSelfServiceAbilities(orgId: string): SelfServiceAbilities {
  const { data } = useGetMyPermissions(orgId)
  const snapshot = (data?.data ?? null) as PermissionSnapshot | null
  return useMemo(
    () =>
      snapshot
        ? deriveSelfServiceAbilities(snapshot)
        : {
            canReadSelf: false,
            canRequestChange: false,
            canDecideChangeRequest: false,
            canCreateLeaveRequest: false,
            canClockIn: false,
            canClockOut: false,
            canReadSensitive: false as const,
          },
    [snapshot],
  )
}

export { getGetMyProfileQueryKey }
