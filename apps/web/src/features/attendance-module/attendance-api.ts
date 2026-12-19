/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 *
 * Generated hook names follow Orval's pattern from the employee client
 * (operationId `listShifts` → `useListShifts` /
 * `getListShiftsQueryKey` / plain `listShifts`).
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
  ATTENDANCE_MAX_PAGE_SIZE,
  ATTENDANCE_OPTION_MAX_LIMIT,
} from "@avuny/contracts/attendance"
import { ORG_STRUCTURE_OPTION_MAX_LIMIT } from "@avuny/contracts/org-structure"
import type {
  AsyncOptionsSource,
  ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  branchOptions,
  employeeOptions,
  getBranchOptionsQueryKey,
  getEmployeeOptionsQueryKey,
  getGetAttendanceCorrectionQueryKey,
  getGetAttendanceRecordQueryKey,
  getGetHolidayCalendarQueryKey,
  getGetHolidayQueryKey,
  getGetOvertimeRuleQueryKey,
  getGetShiftAssignmentQueryKey,
  getGetShiftQueryKey,
  getHolidayCalendarOptionsQueryKey,
  getListAttendanceCorrectionsQueryKey,
  getListAttendanceRecordsQueryKey,
  getListHolidayCalendarsQueryKey,
  getListHolidaysQueryKey,
  getListOvertimeRulesQueryKey,
  getListShiftAssignmentsQueryKey,
  getListShiftsQueryKey,
  getShiftOptionsQueryKey,
  holidayCalendarOptions,
  shiftOptions,
  useBranchOptions,
  useClockIn,
  useClockOut,
  useCreateAttendanceCorrection,
  useCreateHoliday,
  useCreateHolidayCalendar,
  useCreateOvertimeRule,
  useCreateShift,
  useCreateShiftAssignment,
  useDecideAttendanceCorrection,
  useDeleteHoliday,
  useDeleteHolidayCalendar,
  useDeleteOvertimeRule,
  useDeleteShift,
  useDeleteShiftAssignment,
  useEmployeeOptions,
  useGetAttendanceCorrection,
  useGetAttendanceRecord,
  useGetHoliday,
  useGetHolidayCalendar,
  useGetMyPermissions,
  useGetOvertimeRule,
  useGetShift,
  useGetShiftAssignment,
  useHolidayCalendarOptions,
  useListAttendanceCorrections,
  useListAttendanceRecords,
  useListHolidayCalendars,
  useListHolidays,
  useListOvertimeRules,
  useListShiftAssignments,
  useListShifts,
  useShiftOptions,
  useUpdateHoliday,
  useUpdateHolidayCalendar,
  useUpdateOvertimeRule,
  useUpdateShift,
  useUpdateShiftAssignment,
} from "@/api"

import {
  deriveAttendanceAbilities,
  deriveAttendanceCorrectionAbilities,
  deriveAttendanceRecordAbilities,
  deriveHolidayAbilities,
  deriveHolidayCalendarAbilities,
  deriveOvertimeRuleAbilities,
  deriveShiftAbilities,
  deriveShiftAssignmentAbilities,
} from "./lib/attendance-permissions.js"
import type {
  AttendanceAbilities,
  AttendanceCorrectionAbilities,
  AttendanceCorrectionDto,
  AttendanceCorrectionScope,
  AttendanceCorrectionStatus,
  AttendanceDayType,
  AttendanceRecordAbilities,
  AttendanceRecordDto,
  AttendanceRecordScope,
  AttendanceRecordStatus,
  AttendanceSource,
  AttendanceStatus,
  AttendanceStatusScope,
  HolidayCalendarDto,
  HolidayDto,
  OvertimeRuleDto,
  OvertimeRuleScope,
  ResourceAbilities,
  ShiftAssignmentDto,
  ShiftDto,
  TimesheetMonth,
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

export type RawShift = {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr?: string | null
  startTime: string
  endTime: string
  breakMinutes?: number | null
  graceMinutes?: number | null
  crossesMidnight?: boolean
  weeklyOffDays?: number[] | null
  status: AttendanceStatus
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeShift(data: RawShift): ShiftDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    // Backend: nameAr is z.string(), never null — default "" only for a
    // malformed payload, never a real value.
    nameEn: data.nameEn,
    nameAr: data.nameAr ?? "",
    startTime: data.startTime,
    endTime: data.endTime,
    breakMinutes: data.breakMinutes ?? 0,
    graceMinutes: data.graceMinutes ?? 0,
    crossesMidnight: data.crossesMidnight ?? false,
    weeklyOffDays: data.weeklyOffDays ?? [],
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawShiftListItem = RawShift

export function normalizeShiftListItem(data: RawShiftListItem): ShiftDto {
  return normalizeShift(data)
}

export type RawShiftAssignment = {
  id: string
  orgId: string
  employeeId: string
  shiftId: string
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeShiftAssignment(
  data: RawShiftAssignment,
): ShiftAssignmentDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    shiftId: data.shiftId,
    effectiveFrom: data.effectiveFrom,
    effectiveTo: data.effectiveTo ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawShiftAssignmentListItem = RawShiftAssignment

export function normalizeShiftAssignmentListItem(
  data: RawShiftAssignmentListItem,
): ShiftAssignmentDto {
  return normalizeShiftAssignment(data)
}

export type RawAttendanceRecord = {
  id: string
  orgId: string
  employeeId: string
  workDate: string
  checkInAt: string
  checkOutAt?: string | null
  source: AttendanceSource
  status: AttendanceRecordStatus
  shiftId?: string | null
  lateMinutes?: number | null
  earlyMinutes?: number | null
  workedMinutes?: number | null
  overtimeMinutes?: number | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeAttendanceRecord(
  data: RawAttendanceRecord,
): AttendanceRecordDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    workDate: data.workDate,
    checkInAt: data.checkInAt,
    checkOutAt: data.checkOutAt ?? null,
    source: data.source,
    status: data.status,
    shiftId: data.shiftId ?? null,
    // Computed minutes are null while the record is OPEN; the server
    // stores them at close (R2), so a null here is real, never missing.
    lateMinutes: data.lateMinutes ?? null,
    earlyMinutes: data.earlyMinutes ?? null,
    workedMinutes: data.workedMinutes ?? null,
    overtimeMinutes: data.overtimeMinutes ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawAttendanceRecordListItem = RawAttendanceRecord

export function normalizeAttendanceRecordListItem(
  data: RawAttendanceRecordListItem,
): AttendanceRecordDto {
  return normalizeAttendanceRecord(data)
}

export type RawAttendanceCorrection = {
  id: string
  orgId: string
  recordId: string
  requestedBy: string
  reason: string
  proposedCheckInAt?: string | null
  proposedCheckOutAt?: string | null
  proposedWorkDate?: string | null
  status: AttendanceCorrectionStatus
  decidedBy?: string | null
  decidedAt?: string | null
  decisionNote?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeAttendanceCorrection(
  data: RawAttendanceCorrection,
): AttendanceCorrectionDto {
  return {
    id: data.id,
    orgId: data.orgId,
    recordId: data.recordId,
    requestedBy: data.requestedBy,
    reason: data.reason,
    proposedCheckInAt: data.proposedCheckInAt ?? null,
    proposedCheckOutAt: data.proposedCheckOutAt ?? null,
    proposedWorkDate: data.proposedWorkDate ?? null,
    status: data.status,
    decidedBy: data.decidedBy ?? null,
    decidedAt: data.decidedAt ?? null,
    decisionNote: data.decisionNote ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawAttendanceCorrectionListItem = RawAttendanceCorrection

export function normalizeAttendanceCorrectionListItem(
  data: RawAttendanceCorrectionListItem,
): AttendanceCorrectionDto {
  return normalizeAttendanceCorrection(data)
}

export type RawHolidayCalendar = {
  id: string
  orgId: string
  code: string
  nameEn: string
  nameAr?: string | null
  branchId?: string | null
  status: AttendanceStatus
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeHolidayCalendar(
  data: RawHolidayCalendar,
): HolidayCalendarDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    nameEn: data.nameEn,
    nameAr: data.nameAr ?? "",
    branchId: data.branchId ?? null,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawHolidayCalendarListItem = RawHolidayCalendar

export function normalizeHolidayCalendarListItem(
  data: RawHolidayCalendarListItem,
): HolidayCalendarDto {
  return normalizeHolidayCalendar(data)
}

export type RawHoliday = {
  id: string
  orgId: string
  calendarId: string
  date: string
  nameEn: string
  nameAr?: string | null
  paid: boolean
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeHoliday(data: RawHoliday): HolidayDto {
  return {
    id: data.id,
    orgId: data.orgId,
    calendarId: data.calendarId,
    date: data.date,
    nameEn: data.nameEn,
    nameAr: data.nameAr ?? "",
    paid: data.paid,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawHolidayListItem = RawHoliday

export function normalizeHolidayListItem(data: RawHolidayListItem): HolidayDto {
  return normalizeHoliday(data)
}

export type RawOvertimeRule = {
  id: string
  orgId: string
  dayType: AttendanceDayType
  multiplier: number
  dailyCapMinutes?: number | null
  monthlyCapMinutes?: number | null
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export function normalizeOvertimeRule(data: RawOvertimeRule): OvertimeRuleDto {
  return {
    id: data.id,
    orgId: data.orgId,
    dayType: data.dayType,
    multiplier: data.multiplier,
    dailyCapMinutes: data.dailyCapMinutes ?? null,
    monthlyCapMinutes: data.monthlyCapMinutes ?? null,
    effectiveFrom: data.effectiveFrom,
    effectiveTo: data.effectiveTo ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt ?? null,
  }
}

export type RawOvertimeRuleListItem = RawOvertimeRule

export function normalizeOvertimeRuleListItem(
  data: RawOvertimeRuleListItem,
): OvertimeRuleDto {
  return normalizeOvertimeRule(data)
}

/* -------------------------------- queries -------------------------------- */

export interface AttendanceListParams {
  page: number // 1-based
  pageSize: number
  search: string
}

const NO_SHIFTS: ShiftDto[] = []
const NO_ASSIGNMENTS: ShiftAssignmentDto[] = []
const NO_RECORDS: AttendanceRecordDto[] = []
const NO_CORRECTIONS: AttendanceCorrectionDto[] = []
const NO_CALENDARS: HolidayCalendarDto[] = []
const NO_HOLIDAYS: HolidayDto[] = []
const NO_RULES: OvertimeRuleDto[] = []

export function useShiftListQuery(
  orgId: string,
  { page, pageSize, scope, search }: AttendanceListParams & {
    scope: AttendanceStatusScope
  },
) {
  const trimmed = search.trim()
  const query = useListShifts(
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
            normalizeShiftListItem(item as unknown as RawShiftListItem),
          )
        : NO_SHIFTS,
    [responseData],
  )
  return {
    shifts: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useShift(orgId: string, shiftId: string) {
  const query = useGetShift(orgId, shiftId, {
    query: { enabled: Boolean(orgId) && Boolean(shiftId) },
  })
  const raw = query.data?.data
  const shift = useMemo(
    () => (raw ? normalizeShift(raw as unknown as RawShift) : null),
    [raw],
  )
  return { shift, isLoading: query.isLoading, error: query.error }
}

export function useShiftAssignmentListQuery(
  orgId: string,
  {
    page,
    pageSize,
    search,
    employeeId,
    shiftId,
  }: AttendanceListParams & { employeeId?: string; shiftId?: string },
) {
  const trimmed = search.trim()
  const query = useListShiftAssignments(
    orgId,
    {
      page,
      pageSize,
      employeeId: employeeId || undefined,
      shiftId: shiftId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeShiftAssignmentListItem(
              item as unknown as RawShiftAssignmentListItem,
            ),
          )
        : NO_ASSIGNMENTS,
    [responseData],
  )
  return {
    assignments: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useShiftAssignment(orgId: string, assignmentId: string) {
  const query = useGetShiftAssignment(orgId, assignmentId, {
    query: { enabled: Boolean(orgId) && Boolean(assignmentId) },
  })
  const raw = query.data?.data
  const assignment = useMemo(
    () =>
      raw
        ? normalizeShiftAssignment(raw as unknown as RawShiftAssignment)
        : null,
    [raw],
  )
  return { assignment, isLoading: query.isLoading, error: query.error }
}

export function useAttendanceRecordListQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    search,
    employeeId,
    workDateFrom,
    workDateTo,
    source,
  }: AttendanceListParams & {
    scope: AttendanceRecordScope
    employeeId?: string
    workDateFrom?: string
    workDateTo?: string
    source?: AttendanceSource
  },
) {
  const trimmed = search.trim()
  const query = useListAttendanceRecords(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
      workDateFrom: workDateFrom || undefined,
      workDateTo: workDateTo || undefined,
      source,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeAttendanceRecordListItem(
              item as unknown as RawAttendanceRecordListItem,
            ),
          )
        : NO_RECORDS,
    [responseData],
  )
  return {
    records: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useAttendanceRecord(orgId: string, recordId: string) {
  const query = useGetAttendanceRecord(orgId, recordId, {
    query: { enabled: Boolean(orgId) && Boolean(recordId) },
  })
  const raw = query.data?.data
  const record = useMemo(
    () =>
      raw
        ? normalizeAttendanceRecord(raw as unknown as RawAttendanceRecord)
        : null,
    [raw],
  )
  return { record, isLoading: query.isLoading, error: query.error }
}

/**
 * One month of records for the timesheet grid. The list endpoint is
 * offset-paginated, so the month is fetched in a single page at the
 * contract maximum (100); a month with more than 100 records for the
 * whole organization truncates — the grid says so (see TimesheetGrid).
 */
export function useTimesheetQuery(orgId: string, month: TimesheetMonth) {
  const { year, month: monthNumber } = month
  const from = `${year}-${String(monthNumber).padStart(2, "0")}-01`
  const last = new Date(year, monthNumber, 0).getDate()
  const to = `${year}-${String(monthNumber).padStart(2, "0")}-${String(last).padStart(2, "0")}`
  const query = useListAttendanceRecords(
    orgId,
    {
      page: 1,
      pageSize: ATTENDANCE_MAX_PAGE_SIZE,
      workDateFrom: from,
      workDateTo: to,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeAttendanceRecordListItem(
              item as unknown as RawAttendanceRecordListItem,
            ),
          )
        : NO_RECORDS,
    [responseData],
  )
  return {
    records: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useAttendanceCorrectionListQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    search,
    recordId,
  }: AttendanceListParams & {
    scope: AttendanceCorrectionScope
    recordId?: string
  },
) {
  const trimmed = search.trim()
  const query = useListAttendanceCorrections(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      recordId: recordId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeAttendanceCorrectionListItem(
              item as unknown as RawAttendanceCorrectionListItem,
            ),
          )
        : NO_CORRECTIONS,
    [responseData],
  )
  return {
    corrections: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useAttendanceCorrection(orgId: string, correctionId: string) {
  const query = useGetAttendanceCorrection(orgId, correctionId, {
    query: { enabled: Boolean(orgId) && Boolean(correctionId) },
  })
  const raw = query.data?.data
  const correction = useMemo(
    () =>
      raw
        ? normalizeAttendanceCorrection(
            raw as unknown as RawAttendanceCorrection,
          )
        : null,
    [raw],
  )
  return { correction, isLoading: query.isLoading, error: query.error }
}

export function useHolidayCalendarListQuery(
  orgId: string,
  { page, pageSize, scope, search }: AttendanceListParams & {
    scope: AttendanceStatusScope
  },
) {
  const trimmed = search.trim()
  const query = useListHolidayCalendars(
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
            normalizeHolidayCalendarListItem(
              item as unknown as RawHolidayCalendarListItem,
            ),
          )
        : NO_CALENDARS,
    [responseData],
  )
  return {
    calendars: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useHolidayCalendar(orgId: string, calendarId: string) {
  const query = useGetHolidayCalendar(orgId, calendarId, {
    query: { enabled: Boolean(orgId) && Boolean(calendarId) },
  })
  const raw = query.data?.data
  const calendar = useMemo(
    () =>
      raw
        ? normalizeHolidayCalendar(raw as unknown as RawHolidayCalendar)
        : null,
    [raw],
  )
  return { calendar, isLoading: query.isLoading, error: query.error }
}

export function useHolidayListQuery(
  orgId: string,
  {
    page,
    pageSize,
    search,
    calendarId,
    dateFrom,
    dateTo,
  }: AttendanceListParams & {
    calendarId?: string
    dateFrom?: string
    dateTo?: string
  },
) {
  const trimmed = search.trim()
  const query = useListHolidays(
    orgId,
    {
      page,
      pageSize,
      calendarId: calendarId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeHolidayListItem(item as unknown as RawHolidayListItem),
          )
        : NO_HOLIDAYS,
    [responseData],
  )
  return {
    holidays: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useHoliday(orgId: string, holidayId: string) {
  const query = useGetHoliday(orgId, holidayId, {
    query: { enabled: Boolean(orgId) && Boolean(holidayId) },
  })
  const raw = query.data?.data
  const holiday = useMemo(
    () => (raw ? normalizeHoliday(raw as unknown as RawHoliday) : null),
    [raw],
  )
  return { holiday, isLoading: query.isLoading, error: query.error }
}

export function useOvertimeRuleListQuery(
  orgId: string,
  { page, pageSize, scope, search }: AttendanceListParams & {
    scope: OvertimeRuleScope
  },
) {
  const trimmed = search.trim()
  const query = useListOvertimeRules(
    orgId,
    {
      page,
      pageSize,
      dayType: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeOvertimeRuleListItem(
              item as unknown as RawOvertimeRuleListItem,
            ),
          )
        : NO_RULES,
    [responseData],
  )
  return {
    rules: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useOvertimeRule(orgId: string, ruleId: string) {
  const query = useGetOvertimeRule(orgId, ruleId, {
    query: { enabled: Boolean(orgId) && Boolean(ruleId) },
  })
  const raw = query.data?.data
  const rule = useMemo(
    () =>
      raw ? normalizeOvertimeRule(raw as unknown as RawOvertimeRule) : null,
    [raw],
  )
  return { rule, isLoading: query.isLoading, error: query.error }
}

/* ------------------------------- abilities ------------------------------- */

/** What the signed-in user may do; used ONLY to show/hide UI. */
function useAttendanceResourceAbilities<T>(
  orgId: string,
  derive: (snapshot: PermissionSnapshot) => T,
  none: T,
): T {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) return none
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return derive(s)
  }, [snapshot, derive, none])
}

const NO_RECORD_ABILITIES: AttendanceRecordAbilities = {
  canList: false,
  canCreate: false,
  canRead: false,
  canUpdate: false,
  canDelete: false,
  canReadSensitive: false,
  canApproveCorrection: false,
  canReadAll: false,
}

const NO_CORRECTION_ABILITIES: AttendanceCorrectionAbilities = {
  canList: false,
  canCreate: false,
  canRead: false,
  canApproveCorrection: false,
}

const NO_RESOURCE_ABILITIES: ResourceAbilities = {
  canList: false,
  canCreate: false,
  canRead: false,
  canUpdate: false,
  canDelete: false,
  canReadSensitive: false,
}

export function useAttendanceRecordAbilities(
  orgId: string,
): AttendanceRecordAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveAttendanceRecordAbilities,
    NO_RECORD_ABILITIES,
  )
}

export function useAttendanceCorrectionAbilities(
  orgId: string,
): AttendanceCorrectionAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveAttendanceCorrectionAbilities,
    NO_CORRECTION_ABILITIES,
  )
}

export function useShiftAbilities(orgId: string): ResourceAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveShiftAbilities,
    NO_RESOURCE_ABILITIES,
  )
}

export function useShiftAssignmentAbilities(orgId: string): ResourceAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveShiftAssignmentAbilities,
    NO_RESOURCE_ABILITIES,
  )
}

export function useHolidayCalendarAbilities(orgId: string): ResourceAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveHolidayCalendarAbilities,
    NO_RESOURCE_ABILITIES,
  )
}

export function useHolidayAbilities(orgId: string): ResourceAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveHolidayAbilities,
    NO_RESOURCE_ABILITIES,
  )
}

export function useOvertimeRuleAbilities(orgId: string): ResourceAbilities {
  return useAttendanceResourceAbilities(
    orgId,
    deriveOvertimeRuleAbilities,
    NO_RESOURCE_ABILITIES,
  )
}

export function useAttendanceAbilities(orgId: string): AttendanceAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        attendance: NO_RECORD_ABILITIES,
        correction: NO_CORRECTION_ABILITIES,
        shift: NO_RESOURCE_ABILITIES,
        shiftAssignment: NO_RESOURCE_ABILITIES,
        holidayCalendar: NO_RESOURCE_ABILITIES,
        holiday: NO_RESOURCE_ABILITIES,
        overtimeRule: NO_RESOURCE_ABILITIES,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveAttendanceAbilities(s)
  }, [snapshot])
}

/* --------------------------- async option sources -------------------------- */

const ATTENDANCE_OPTIONS_PAGE_SIZE = 20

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
 * Shared body for the per-resource option sources below. Same behavior
 * as the org-structure module's sources (debounced search, nothing
 * fetched until the list is first opened, cursor pagination, deduped
 * options).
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
          limit: ATTENDANCE_OPTIONS_PAGE_SIZE,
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

/** Shifts as an async combobox source (assignment shift picker). */
export function useShiftOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    shiftOptions,
    getShiftOptionsQueryKey(orgId),
    "shift-options",
  )
}

/** Holiday calendars as an async combobox source (holiday calendar picker). */
export function useHolidayCalendarOptionsSource(
  orgId: string,
): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    holidayCalendarOptions,
    getHolidayCalendarOptionsQueryKey(orgId),
    "holiday-calendar-options",
  )
}

/**
 * Employees as an async combobox source (clock-in employee picker,
 * assignment employee picker). Same shape as the org-structure
 * module's head-employee source, implemented here so this feature
 * never imports another feature's API file.
 */
export function useAttendanceEmployeeOptionsSource(
  orgId: string,
): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    employeeOptions,
    getEmployeeOptionsQueryKey(orgId),
    "attendance-employee-options",
  )
}

/**
 * Branches as an async combobox source (holiday-calendar branch
 * picker). Same shape as the org-structure module's branch source,
 * implemented here so this feature never imports another feature's
 * API file.
 */
export function useBranchOptionsSource(orgId: string): AsyncOptionsSource {
  return useCursorOptionsSource(
    orgId,
    branchOptions,
    getBranchOptionsQueryKey(orgId),
    "attendance-branch-options",
  )
}

/* ------------------------------- display names ------------------------------ */

/** Shift display names (assignment columns). First options page only. */
export function useShiftNames(orgId: string): {
  getShiftName: (shiftId: string) => string | null
} {
  const query = useShiftOptions(
    orgId,
    { limit: ATTENDANCE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getShiftName = useCallback(
    (shiftId: string) => byId.get(shiftId) ?? null,
    [byId],
  )
  return { getShiftName }
}

/** Holiday calendar display names. First options page only. */
export function useHolidayCalendarNames(orgId: string): {
  getHolidayCalendarName: (calendarId: string) => string | null
} {
  const query = useHolidayCalendarOptions(
    orgId,
    { limit: ATTENDANCE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getHolidayCalendarName = useCallback(
    (calendarId: string) => byId.get(calendarId) ?? null,
    [byId],
  )
  return { getHolidayCalendarName }
}

/** Employee display names (record / assignment columns). First options page only. */
export function useAttendanceEmployeeNames(orgId: string): {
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

/** Branch display names (holiday-calendar columns). First options page only. */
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

/* ------------------------------- mutations ------------------------------- */

function useInvalidateShifts(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (shiftId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListShiftsQueryKey(orgId),
        }),
        shiftId
          ? queryClient.invalidateQueries({
              queryKey: getGetShiftQueryKey(orgId, shiftId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateShiftAssignments(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (assignmentId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListShiftAssignmentsQueryKey(orgId),
        }),
        assignmentId
          ? queryClient.invalidateQueries({
              queryKey: getGetShiftAssignmentQueryKey(orgId, assignmentId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateRecords(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (recordId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListAttendanceRecordsQueryKey(orgId),
        }),
        recordId
          ? queryClient.invalidateQueries({
              queryKey: getGetAttendanceRecordQueryKey(orgId, recordId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateCorrections(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (correctionId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListAttendanceCorrectionsQueryKey(orgId),
        }),
        correctionId
          ? queryClient.invalidateQueries({
              queryKey: getGetAttendanceCorrectionQueryKey(orgId, correctionId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateHolidayCalendars(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (calendarId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListHolidayCalendarsQueryKey(orgId),
        }),
        calendarId
          ? queryClient.invalidateQueries({
              queryKey: getGetHolidayCalendarQueryKey(orgId, calendarId),
            })
          : Promise.resolve(),
        // Holidays show the calendar name.
        queryClient.invalidateQueries({
          queryKey: getListHolidaysQueryKey(orgId),
        }),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateHolidays(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (holidayId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListHolidaysQueryKey(orgId),
        }),
        holidayId
          ? queryClient.invalidateQueries({
              queryKey: getGetHolidayQueryKey(orgId, holidayId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

function useInvalidateOvertimeRules(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (ruleId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListOvertimeRulesQueryKey(orgId),
        }),
        ruleId
          ? queryClient.invalidateQueries({
              queryKey: getGetOvertimeRuleQueryKey(orgId, ruleId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateShiftMutation(orgId: string) {
  const invalidate = useInvalidateShifts(orgId)
  return useCreateShift({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, shiftId, data })` */
export function useUpdateShiftMutation(orgId: string) {
  const invalidate = useInvalidateShifts(orgId)
  return useUpdateShift({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.shiftId) },
  })
}

/** `mutateAsync({ orgId, shiftId })` */
export function useDeleteShiftMutation(orgId: string) {
  const invalidate = useInvalidateShifts(orgId)
  return useDeleteShift({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateShiftAssignmentMutation(orgId: string) {
  const invalidate = useInvalidateShiftAssignments(orgId)
  return useCreateShiftAssignment({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, assignmentId, data })` */
export function useUpdateShiftAssignmentMutation(orgId: string) {
  const invalidate = useInvalidateShiftAssignments(orgId)
  return useUpdateShiftAssignment({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.assignmentId),
    },
  })
}

/** `mutateAsync({ orgId, assignmentId })` */
export function useDeleteShiftAssignmentMutation(orgId: string) {
  const invalidate = useInvalidateShiftAssignments(orgId)
  return useDeleteShiftAssignment({
    mutation: { onSuccess: () => invalidate() },
  })
}

/**
 * `mutateAsync({ orgId, data })` — clocks an employee in and opens a
 * record. Invalidates the records list (Today board + timesheet).
 */
export function useClockInMutation(orgId: string) {
  const invalidate = useInvalidateRecords(orgId)
  return useClockIn({ mutation: { onSuccess: () => invalidate() } })
}

/**
 * `mutateAsync({ orgId, recordId, data })` — clocks out and closes the
 * record, storing the computed minutes.
 */
export function useClockOutMutation(orgId: string) {
  const invalidate = useInvalidateRecords(orgId)
  return useClockOut({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.recordId) },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateAttendanceCorrectionMutation(orgId: string) {
  const invalidate = useInvalidateCorrections(orgId)
  return useCreateAttendanceCorrection({
    mutation: { onSuccess: () => invalidate() },
  })
}

/**
 * `mutateAsync({ orgId, correctionId, data })` — approve or reject.
 * Approving applies the proposed values to the record, so the records
 * list is invalidated too.
 */
export function useDecideAttendanceCorrectionMutation(orgId: string) {
  const invalidateCorrections = useInvalidateCorrections(orgId)
  const invalidateRecords = useInvalidateRecords(orgId)
  return useDecideAttendanceCorrection({
    mutation: {
      onSuccess: (_res, vars) =>
        Promise.all([
          invalidateCorrections(vars.correctionId),
          invalidateRecords(),
        ]),
    },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateHolidayCalendarMutation(orgId: string) {
  const invalidate = useInvalidateHolidayCalendars(orgId)
  return useCreateHolidayCalendar({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, calendarId, data })` */
export function useUpdateHolidayCalendarMutation(orgId: string) {
  const invalidate = useInvalidateHolidayCalendars(orgId)
  return useUpdateHolidayCalendar({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.calendarId) },
  })
}

/** `mutateAsync({ orgId, calendarId })` */
export function useDeleteHolidayCalendarMutation(orgId: string) {
  const invalidate = useInvalidateHolidayCalendars(orgId)
  return useDeleteHolidayCalendar({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateHolidayMutation(orgId: string) {
  const invalidate = useInvalidateHolidays(orgId)
  return useCreateHoliday({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, holidayId, data })` */
export function useUpdateHolidayMutation(orgId: string) {
  const invalidate = useInvalidateHolidays(orgId)
  return useUpdateHoliday({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.holidayId) },
  })
}

/** `mutateAsync({ orgId, holidayId })` */
export function useDeleteHolidayMutation(orgId: string) {
  const invalidate = useInvalidateHolidays(orgId)
  return useDeleteHoliday({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateOvertimeRuleMutation(orgId: string) {
  const invalidate = useInvalidateOvertimeRules(orgId)
  return useCreateOvertimeRule({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, ruleId, data })` */
export function useUpdateOvertimeRuleMutation(orgId: string) {
  const invalidate = useInvalidateOvertimeRules(orgId)
  return useUpdateOvertimeRule({
    mutation: { onSuccess: (_res, vars) => invalidate(vars.ruleId) },
  })
}

/** `mutateAsync({ orgId, ruleId })` */
export function useDeleteOvertimeRuleMutation(orgId: string) {
  const invalidate = useInvalidateOvertimeRules(orgId)
  return useDeleteOvertimeRule({
    mutation: { onSuccess: () => invalidate() },
  })
}
