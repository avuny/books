import type {
  HrAttendanceCorrection,
  HrAttendanceRecord,
  HrEmployee,
  HrHoliday,
  HrHolidayCalendar,
  HrOvertimeRule,
  HrShift,
  HrShiftAssignment,
  NewHrAttendanceCorrection,
  NewHrAttendanceRecord,
  NewHrHoliday,
  NewHrHolidayCalendar,
  NewHrOvertimeRule,
  NewHrShift,
  NewHrShiftAssignment,
  Tx,
} from "@avuny/db"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type {
  AttendanceCorrectionListFilters,
  AttendanceCorrectionPatch,
  AttendanceOptionsFilters,
  AttendanceOptionRow,
  AttendanceAbsenceInputs,
  AttendanceRecordListFilters,
  AttendanceRecordPatch,
  AttendanceReportFilter,
  AttendanceRepository,
  HolidayCalendarListFilters,
  HolidayCalendarPatch,
  HolidayListFilters,
  HolidayPatch,
  OvertimeRuleListFilters,
  OvertimeRulePatch,
  ShiftAssignmentListFilters,
  ShiftAssignmentPatch,
  ShiftListFilters,
  ShiftPatch,
} from "./attendance.repository.js"
import { rangesOverlap } from "./attendance.rules.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  AttendanceScope,
  ModuleGate,
  PermissionChecker,
  ScopeResolver,
} from "./attendance.types.js"

export const ATTENDANCE_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeShiftRow(overrides: Partial<HrShift> = {}): HrShift {
  return {
    id: "shift-1",
    orgId: "org-1",
    code: "DAY",
    status: "ACTIVE",
    nameEn: "Day shift",
    nameAr: "وردية نهارية",
    startTime: "09:00",
    endTime: "17:00",
    breakMinutes: 60,
    graceMinutes: 15,
    crossesMidnight: false,
    weeklyOffDays: [5, 6],
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeShiftAssignmentRow(
  overrides: Partial<HrShiftAssignment> = {}
): HrShiftAssignment {
  return {
    id: "assignment-1",
    orgId: "org-1",
    employeeId: "employee-1",
    shiftId: "shift-1",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeAttendanceRecordRow(
  overrides: Partial<HrAttendanceRecord> = {}
): HrAttendanceRecord {
  return {
    id: "record-1",
    orgId: "org-1",
    employeeId: "employee-1",
    workDate: "2026-01-05",
    checkInAt: new Date("2026-01-05T07:00:00Z"),
    checkOutAt: null,
    source: "WEB",
    status: "OPEN",
    shiftId: null,
    lateMinutes: null,
    earlyMinutes: null,
    workedMinutes: null,
    overtimeMinutes: null,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeAttendanceCorrectionRow(
  overrides: Partial<HrAttendanceCorrection> = {}
): HrAttendanceCorrection {
  return {
    id: "correction-1",
    orgId: "org-1",
    recordId: "record-1",
    requestedBy: "actor-2",
    reason: "Forgot to clock out",
    proposedCheckInAt: null,
    proposedCheckOutAt: new Date("2026-01-05T15:00:00Z"),
    proposedWorkDate: null,
    status: "PENDING",
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeHolidayCalendarRow(
  overrides: Partial<HrHolidayCalendar> = {}
): HrHolidayCalendar {
  return {
    id: "calendar-1",
    orgId: "org-1",
    code: "MAIN",
    status: "ACTIVE",
    nameEn: "Main calendar",
    nameAr: "التقويم الرئيسي",
    branchId: null,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeHolidayRow(overrides: Partial<HrHoliday> = {}): HrHoliday {
  return {
    id: "holiday-1",
    orgId: "org-1",
    calendarId: "calendar-1",
    date: "2026-01-07",
    nameEn: "New Year",
    nameAr: "رأس السنة",
    paid: true,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeOvertimeRuleRow(
  overrides: Partial<HrOvertimeRule> = {}
): HrOvertimeRule {
  return {
    id: "rule-1",
    orgId: "org-1",
    dayType: "WORKDAY",
    // Drizzle numeric(10, 4) parses to a string; test rows use the
    // stored shape (a TEST multiplier, never a statutory figure — H9).
    multiplier: "1.5000",
    dailyCapMinutes: 120,
    monthlyCapMinutes: 600,
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeEmployeeRow(overrides: Partial<HrEmployee> = {}): HrEmployee {
  return {
    id: "employee-1",
    orgId: "org-1",
    code: "HR-EMP-000001",
    status: "ACTIVE",
    firstNameEn: "Ada",
    lastNameEn: "Lovelace",
    firstNameAr: "أدا",
    lastNameAr: "لوفليس",
    nationalId: "TEST-NATIONAL-ID-0001",
    birthDate: "1998-01-01",
    hireDate: "2026-01-01",
    terminationDate: null,
    departmentId: null,
    positionId: null,
    branchId: null,
    managerId: null,
    userId: null,
    partyId: null,
    createdAt: ATTENDANCE_TEST_NOW,
    updatedAt: ATTENDANCE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

type Initial = {
  shifts?: HrShift[]
  assignments?: HrShiftAssignment[]
  records?: HrAttendanceRecord[]
  corrections?: HrAttendanceCorrection[]
  calendars?: HrHolidayCalendar[]
  holidays?: HrHoliday[]
  rules?: HrOvertimeRule[]
  employees?: HrEmployee[]
}

/**
 * In-memory AttendanceRepository for unit tests: org-scoped,
 * soft-delete aware; list filtering, ordering, overlap checks and
 * the rule-in-force lookups mirror the Drizzle repository.
 */
export function createFakeAttendanceRepository(
  initial: Initial = {}
): AttendanceRepository & {
  shifts: Map<string, HrShift>
  assignments: Map<string, HrShiftAssignment>
  records: Map<string, HrAttendanceRecord>
  corrections: Map<string, HrAttendanceCorrection>
  calendars: Map<string, HrHolidayCalendar>
  holidays: Map<string, HrHoliday>
  rules: Map<string, HrOvertimeRule>
  employees: Map<string, HrEmployee>
  timezone: string
} {
  const shifts = new Map<string, HrShift>(
    (initial.shifts ?? []).map((r) => [r.id, { ...r }])
  )
  const assignments = new Map<string, HrShiftAssignment>(
    (initial.assignments ?? []).map((r) => [r.id, { ...r }])
  )
  const records = new Map<string, HrAttendanceRecord>(
    (initial.records ?? []).map((r) => [r.id, { ...r }])
  )
  const corrections = new Map<string, HrAttendanceCorrection>(
    (initial.corrections ?? []).map((r) => [r.id, { ...r }])
  )
  const calendars = new Map<string, HrHolidayCalendar>(
    (initial.calendars ?? []).map((r) => [r.id, { ...r }])
  )
  const holidays = new Map<string, HrHoliday>(
    (initial.holidays ?? []).map((r) => [r.id, { ...r }])
  )
  const rules = new Map<string, HrOvertimeRule>(
    (initial.rules ?? []).map((r) => [r.id, { ...r }])
  )
  const employees = new Map<string, HrEmployee>(
    (initial.employees ?? []).map((r) => [r.id, { ...r }])
  )
  let seq = 100
  // The org time zone the fake reports (R1 tests set it, e.g. to
  // Africa/Cairo for the midnight-boundary test).
  const state = { timezone: "UTC" }

  const aliveShifts = (orgId: string) =>
    [...shifts.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)
  const aliveAssignments = (orgId: string) =>
    [...assignments.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveRecords = (orgId: string) =>
    [...records.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)
  const aliveCorrections = (orgId: string) =>
    [...corrections.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveCalendars = (orgId: string) =>
    [...calendars.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveHolidays = (orgId: string) =>
    [...holidays.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)
  const aliveRules = (orgId: string) =>
    [...rules.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)

  const paginate = <T,>(rows: T[], page: number, pageSize: number) => ({
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
  })

  const optionsPage = (
    rows: Array<{ id: string; name: string; sortKey: string }>,
    filters: AttendanceOptionsFilters
  ): AttendanceOptionRow[] => {
    const q = filters.search?.toLowerCase()
    const sorted = rows
      .filter((r) => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id))
    const after = filters.after
    const windowed = after
      ? sorted.filter(
          (r) =>
            r.sortKey > after.name ||
            (r.sortKey === after.name && r.id > after.id)
        )
      : sorted
    return windowed.slice(0, filters.limit)
  }

  const repo: AttendanceRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async getOrgTimezone(_orgId: string, _tx?: Tx): Promise<string | null> {
      return state.timezone
    },

    async findEmployeeById(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrEmployee | null> {
      const row = employees.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findDirectReportIds(
      orgId: string,
      managerEmployeeId: string,
      _tx?: Tx
    ): Promise<string[]> {
      return [...employees.values()]
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.deletedAt === null &&
            r.managerId === managerEmployeeId
        )
        .map((r) => r.id)
    },

    async insertShift(
      orgId: string,
      values: Omit<NewHrShift, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrShift> {
      const row: HrShift = {
        id: `shift-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "ACTIVE",
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        startTime: values.startTime,
        endTime: values.endTime,
        breakMinutes: values.breakMinutes ?? 0,
        graceMinutes: values.graceMinutes ?? 0,
        crossesMidnight: values.crossesMidnight ?? false,
        weeklyOffDays: values.weeklyOffDays ?? [],
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      shifts.set(row.id, row)
      return { ...row }
    },

    async findShiftById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrShift | null> {
      const row = shifts.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findShiftByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrShift | null> {
      const row = aliveShifts(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listShifts(
      orgId: string,
      filters: ShiftListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrShift[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = aliveShifts(orgId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !q ||
            [r.code, r.nameEn, r.nameAr].some((v) =>
              v.toLowerCase().includes(q)
            )
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async listShiftOptions(
      orgId: string,
      filters: AttendanceOptionsFilters,
      _tx?: Tx
    ): Promise<AttendanceOptionRow[]> {
      return optionsPage(
        aliveShifts(orgId).map((r) => ({
          id: r.id,
          name: r.nameEn,
          sortKey: r.nameEn.toLowerCase(),
        })),
        filters
      )
    },

    async updateShift(
      orgId: string,
      id: string,
      patch: ShiftPatch,
      _tx?: Tx
    ): Promise<HrShift | null> {
      const row = shifts.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrShift = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      shifts.set(id, updated)
      return { ...updated }
    },

    async softDeleteShift(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrShift | null> {
      const row = shifts.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrShift = {
        ...row,
        deletedAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      shifts.set(id, updated)
      return { ...updated }
    },

    async countShiftAssignments(
      orgId: string,
      shiftId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveAssignments(orgId).filter((r) => r.shiftId === shiftId).length
    },

    async insertShiftAssignment(
      orgId: string,
      values: Omit<NewHrShiftAssignment, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrShiftAssignment> {
      const row: HrShiftAssignment = {
        id: `assignment-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        shiftId: values.shiftId,
        effectiveFrom: values.effectiveFrom,
        effectiveTo: values.effectiveTo ?? null,
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      assignments.set(row.id, row)
      return { ...row }
    },

    async findShiftAssignmentById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrShiftAssignment | null> {
      const row = assignments.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findAssignmentInForce(
      orgId: string,
      employeeId: string,
      workDate: string,
      _tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const found = aliveAssignments(orgId)
        .filter((r) => r.employeeId === employeeId)
        .filter(
          (r) =>
            r.effectiveFrom <= workDate &&
            (r.effectiveTo === null || r.effectiveTo >= workDate)
        )
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      return found[0] ? { ...found[0] } : null
    },

    async findOverlappingAssignment(
      orgId: string,
      employeeId: string,
      effectiveFrom: string,
      effectiveTo: string | null,
      excludeId?: string,
      _tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const found = aliveAssignments(orgId).find(
        (r) =>
          r.employeeId === employeeId &&
          r.id !== excludeId &&
          rangesOverlap(
            r.effectiveFrom,
            r.effectiveTo,
            effectiveFrom,
            effectiveTo
          )
      )
      return found ? { ...found } : null
    },

    async listShiftAssignments(
      orgId: string,
      filters: ShiftAssignmentListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrShiftAssignment[]; total: number }> {
      const filtered = aliveAssignments(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter(
          (r) => !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.shiftId || r.shiftId === filters.shiftId)
        .filter(
          (r) =>
            !filters.effectiveOn ||
            (r.effectiveFrom <= filters.effectiveOn &&
              (r.effectiveTo === null || r.effectiveTo >= filters.effectiveOn))
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async updateShiftAssignment(
      orgId: string,
      id: string,
      patch: ShiftAssignmentPatch,
      _tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const row = assignments.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrShiftAssignment = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      assignments.set(id, updated)
      return { ...updated }
    },

    async softDeleteShiftAssignment(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const row = assignments.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrShiftAssignment = {
        ...row,
        deletedAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      assignments.set(id, updated)
      return { ...updated }
    },

    async insertAttendanceRecord(
      orgId: string,
      values: Omit<NewHrAttendanceRecord, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrAttendanceRecord> {
      const row: HrAttendanceRecord = {
        id: `record-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        workDate: values.workDate,
        checkInAt: values.checkInAt,
        checkOutAt: values.checkOutAt ?? null,
        source: values.source ?? "WEB",
        status: values.status ?? "OPEN",
        shiftId: values.shiftId ?? null,
        lateMinutes: values.lateMinutes ?? null,
        earlyMinutes: values.earlyMinutes ?? null,
        workedMinutes: values.workedMinutes ?? null,
        overtimeMinutes: values.overtimeMinutes ?? null,
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      records.set(row.id, row)
      return { ...row }
    },

    async findAttendanceRecordById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrAttendanceRecord | null> {
      const row = records.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findOpenAttendanceRecord(
      orgId: string,
      employeeId: string,
      workDate: string,
      _tx?: Tx
    ): Promise<HrAttendanceRecord | null> {
      const row = aliveRecords(orgId).find(
        (r) =>
          r.employeeId === employeeId &&
          r.workDate === workDate &&
          r.status === "OPEN"
      )
      return row ? { ...row } : null
    },

    async listAttendanceRecords(
      orgId: string,
      filters: AttendanceRecordListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrAttendanceRecord[]; total: number }> {
      const filtered = aliveRecords(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter(
          (r) => !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.workDateFrom || r.workDate >= filters.workDateFrom)
        .filter((r) => !filters.workDateTo || r.workDate <= filters.workDateTo)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.source || r.source === filters.source)
        .sort(
          (a, b) =>
            b.workDate.localeCompare(a.workDate) ||
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async updateAttendanceRecord(
      orgId: string,
      id: string,
      patch: AttendanceRecordPatch,
      _tx?: Tx
    ): Promise<HrAttendanceRecord | null> {
      const row = records.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrAttendanceRecord = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      records.set(id, updated)
      return { ...updated }
    },

    async sumOvertimeMinutesInMonth(
      orgId: string,
      employeeId: string,
      workDate: string,
      excludeRecordId?: string,
      _tx?: Tx
    ): Promise<number> {
      const monthStart = workDate.slice(0, 7) + "-01"
      const [year, month] = monthStart.split("-").map(Number)
      const nextMonth =
        month === 12
          ? `${(year ?? 0) + 1}-01-01`
          : `${year}-${String((month ?? 0) + 1).padStart(2, "0")}-01`
      return aliveRecords(orgId)
        .filter((r) => r.employeeId === employeeId)
        .filter((r) => r.workDate >= monthStart && r.workDate < nextMonth)
        .filter((r) => r.status === "CLOSED" || r.status === "CORRECTED")
        .filter((r) => r.id !== excludeRecordId)
        .reduce((sum, r) => sum + (r.overtimeMinutes ?? 0), 0)
    },

    async insertAttendanceCorrection(
      orgId: string,
      values: Omit<NewHrAttendanceCorrection, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrAttendanceCorrection> {
      const row: HrAttendanceCorrection = {
        id: `correction-${seq++}`,
        orgId,
        recordId: values.recordId,
        requestedBy: values.requestedBy,
        reason: values.reason,
        proposedCheckInAt: values.proposedCheckInAt ?? null,
        proposedCheckOutAt: values.proposedCheckOutAt ?? null,
        proposedWorkDate: values.proposedWorkDate ?? null,
        status: values.status ?? "PENDING",
        decidedBy: values.decidedBy ?? null,
        decidedAt: values.decidedAt ?? null,
        decisionNote: values.decisionNote ?? null,
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      corrections.set(row.id, row)
      return { ...row }
    },

    async findAttendanceCorrectionById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrAttendanceCorrection | null> {
      const row = corrections.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async listAttendanceCorrections(
      orgId: string,
      filters: AttendanceCorrectionListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrAttendanceCorrection[]; total: number }> {
      const filtered = aliveCorrections(orgId)
        .filter((r) => !filters.recordId || r.recordId === filters.recordId)
        .filter((r) => !filters.status || r.status === filters.status)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async updateAttendanceCorrection(
      orgId: string,
      id: string,
      patch: AttendanceCorrectionPatch,
      _tx?: Tx
    ): Promise<HrAttendanceCorrection | null> {
      const row = corrections.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrAttendanceCorrection = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      corrections.set(id, updated)
      return { ...updated }
    },

    async countPendingCorrections(orgId: string, _tx?: Tx): Promise<number> {
      return aliveCorrections(orgId).filter((r) => r.status === "PENDING")
        .length
    },

    async insertHolidayCalendar(
      orgId: string,
      values: Omit<NewHrHolidayCalendar, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrHolidayCalendar> {
      const row: HrHolidayCalendar = {
        id: `calendar-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "ACTIVE",
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        branchId: values.branchId ?? null,
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      calendars.set(row.id, row)
      return { ...row }
    },

    async findHolidayCalendarById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrHolidayCalendar | null> {
      const row = calendars.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findHolidayCalendarByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrHolidayCalendar | null> {
      const row = aliveCalendars(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listHolidayCalendars(
      orgId: string,
      filters: HolidayCalendarListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrHolidayCalendar[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = aliveCalendars(orgId)
        .filter((r) => !filters.branchId || r.branchId === filters.branchId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter(
          (r) =>
            !q ||
            [r.code, r.nameEn, r.nameAr].some((v) =>
              v.toLowerCase().includes(q)
            )
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async listHolidayCalendarOptions(
      orgId: string,
      filters: AttendanceOptionsFilters,
      _tx?: Tx
    ): Promise<AttendanceOptionRow[]> {
      return optionsPage(
        aliveCalendars(orgId).map((r) => ({
          id: r.id,
          name: r.nameEn,
          sortKey: r.nameEn.toLowerCase(),
        })),
        filters
      )
    },

    async updateHolidayCalendar(
      orgId: string,
      id: string,
      patch: HolidayCalendarPatch,
      _tx?: Tx
    ): Promise<HrHolidayCalendar | null> {
      const row = calendars.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrHolidayCalendar = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      calendars.set(id, updated)
      return { ...updated }
    },

    async softDeleteHolidayCalendar(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrHolidayCalendar | null> {
      const row = calendars.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrHolidayCalendar = {
        ...row,
        deletedAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      calendars.set(id, updated)
      return { ...updated }
    },

    async countHolidaysInCalendar(
      orgId: string,
      calendarId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveHolidays(orgId).filter((r) => r.calendarId === calendarId)
        .length
    },

    async insertHoliday(
      orgId: string,
      values: Omit<NewHrHoliday, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrHoliday> {
      const row: HrHoliday = {
        id: `holiday-${seq++}`,
        orgId,
        calendarId: values.calendarId,
        date: values.date,
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        paid: values.paid,
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      holidays.set(row.id, row)
      return { ...row }
    },

    async findHolidayById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrHoliday | null> {
      const row = holidays.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findHolidayByCalendarDate(
      orgId: string,
      calendarId: string,
      date: string,
      _tx?: Tx
    ): Promise<HrHoliday | null> {
      const row = aliveHolidays(orgId).find(
        (r) => r.calendarId === calendarId && r.date === date
      )
      return row ? { ...row } : null
    },

    async findHolidaysOnDate(
      orgId: string,
      date: string,
      _tx?: Tx
    ): Promise<Array<{ date: string; paid: boolean }>> {
      return aliveHolidays(orgId)
        .filter((r) => r.date === date)
        .filter((r) => {
          const calendar = calendars.get(r.calendarId)
          return (
            calendar &&
            calendar.orgId === orgId &&
            calendar.deletedAt === null &&
            calendar.status === "ACTIVE"
          )
        })
        .map((r) => ({ date: r.date, paid: r.paid }))
    },

    async listHolidays(
      orgId: string,
      filters: HolidayListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrHoliday[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = aliveHolidays(orgId)
        .filter((r) => !filters.calendarId || r.calendarId === filters.calendarId)
        .filter((r) => !filters.dateFrom || r.date >= filters.dateFrom)
        .filter((r) => !filters.dateTo || r.date <= filters.dateTo)
        .filter(
          (r) =>
            !q ||
            [r.nameEn, r.nameAr].some((v) => v.toLowerCase().includes(q))
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            b.createdAt.getTime() - a.createdAt.getTime()
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async updateHoliday(
      orgId: string,
      id: string,
      patch: HolidayPatch,
      _tx?: Tx
    ): Promise<HrHoliday | null> {
      const row = holidays.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrHoliday = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      holidays.set(id, updated)
      return { ...updated }
    },

    async softDeleteHoliday(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrHoliday | null> {
      const row = holidays.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrHoliday = {
        ...row,
        deletedAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      holidays.set(id, updated)
      return { ...updated }
    },

    async insertOvertimeRule(
      orgId: string,
      values: Omit<NewHrOvertimeRule, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrOvertimeRule> {
      const row: HrOvertimeRule = {
        id: `rule-${seq++}`,
        orgId,
        dayType: values.dayType,
        multiplier: values.multiplier,
        dailyCapMinutes: values.dailyCapMinutes ?? null,
        monthlyCapMinutes: values.monthlyCapMinutes ?? null,
        effectiveFrom: values.effectiveFrom,
        effectiveTo: values.effectiveTo ?? null,
        createdAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      rules.set(row.id, row)
      return { ...row }
    },

    async findOvertimeRuleById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrOvertimeRule | null> {
      const row = rules.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findOvertimeRuleInForce(
      orgId: string,
      dayType: string,
      workDate: string,
      _tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const found = aliveRules(orgId)
        .filter((r) => r.dayType === dayType)
        .filter(
          (r) =>
            r.effectiveFrom <= workDate &&
            (r.effectiveTo === null || r.effectiveTo >= workDate)
        )
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      return found[0] ? { ...found[0] } : null
    },

    async findOverlappingOvertimeRule(
      orgId: string,
      dayType: string,
      effectiveFrom: string,
      effectiveTo: string | null,
      excludeId?: string,
      _tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const found = aliveRules(orgId).find(
        (r) =>
          r.dayType === dayType &&
          r.id !== excludeId &&
          rangesOverlap(
            r.effectiveFrom,
            r.effectiveTo,
            effectiveFrom,
            effectiveTo
          )
      )
      return found ? { ...found } : null
    },

    async listOvertimeRules(
      orgId: string,
      filters: OvertimeRuleListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrOvertimeRule[]; total: number }> {
      const filtered = aliveRules(orgId)
        .filter((r) => !filters.dayType || r.dayType === filters.dayType)
        .filter(
          (r) =>
            !filters.effectiveOn ||
            (r.effectiveFrom <= filters.effectiveOn &&
              (r.effectiveTo === null || r.effectiveTo >= filters.effectiveOn))
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async updateOvertimeRule(
      orgId: string,
      id: string,
      patch: OvertimeRulePatch,
      _tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const row = rules.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrOvertimeRule = {
        ...row,
        ...patch,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      rules.set(id, updated)
      return { ...updated }
    },

    async softDeleteOvertimeRule(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrOvertimeRule | null> {
      const row = rules.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrOvertimeRule = {
        ...row,
        deletedAt: ATTENDANCE_TEST_NOW,
        updatedAt: ATTENDANCE_TEST_NOW,
      }
      rules.set(id, updated)
      return { ...updated }
    },

    /* ------------------------------------------------- HR reports (#476) */

    /** Mirrors listAbsenceInputsForReport over the in-memory stores. */
    async listAbsenceInputsForReport(
      orgId: string,
      filter: AttendanceReportFilter,
      _tx?: Tx
    ): Promise<AttendanceAbsenceInputs> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return { assignments: [], records: [], holidayDates: [] }
      }
      const employeeInScope = (employeeId: string): HrEmployee | null => {
        const employee = employees.get(employeeId)
        if (!employee || employee.orgId !== orgId || employee.deletedAt !== null)
          return null
        if (
          filter.employeeIds !== null &&
          !filter.employeeIds.includes(employee.id)
        )
          return null
        if (filter.departmentId && employee.departmentId !== filter.departmentId)
          return null
        if (filter.branchId && employee.branchId !== filter.branchId) return null
        return employee
      }
      const assignmentsOut: AttendanceAbsenceInputs["assignments"] = []
      for (const assignment of aliveAssignments(orgId)) {
        if (
          assignment.effectiveFrom > filter.to ||
          (assignment.effectiveTo !== null &&
            assignment.effectiveTo < filter.from)
        )
          continue
        const shift = shifts.get(assignment.shiftId)
        if (!shift || shift.orgId !== orgId || shift.deletedAt !== null) continue
        const employee = employeeInScope(assignment.employeeId)
        if (!employee) continue
        assignmentsOut.push({
          employeeId: assignment.employeeId,
          departmentId: employee.departmentId,
          branchId: employee.branchId,
          status: employee.status,
          hireDate: employee.hireDate,
          terminationDate: employee.terminationDate,
          weeklyOffDays: shift.weeklyOffDays ?? [],
          effectiveFrom: assignment.effectiveFrom,
          effectiveTo: assignment.effectiveTo,
        })
      }
      const recordsOut = aliveRecords(orgId)
        .filter((r) => r.workDate >= filter.from && r.workDate <= filter.to)
        .filter((r) => employeeInScope(r.employeeId) !== null)
        .map((r) => ({
          employeeId: r.employeeId,
          workDate: r.workDate,
          lateMinutes: r.lateMinutes ?? 0,
        }))
      const holidayDates = [
        ...new Set(
          aliveHolidays(orgId)
            .filter((h) => h.date >= filter.from && h.date <= filter.to)
            .filter((h) => {
              const calendar = calendars.get(h.calendarId)
              return (
                calendar !== undefined &&
                calendar.orgId === orgId &&
                calendar.status === "ACTIVE" &&
                calendar.deletedAt === null
              )
            })
            .map((h) => h.date)
        ),
      ]
      return { assignments: assignmentsOut, records: recordsOut, holidayDates }
    },
  }

  const fake = {
    ...repo,
    shifts,
    assignments,
    records,
    corrections,
    calendars,
    holidays,
    rules,
    employees,
    get timezone() {
      return state.timezone
    },
    set timezone(value: string) {
      state.timezone = value
    },
  }
  return fake
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

/**
 * Per-key permission fake (employee precedent). With no denied keys,
 * every check passes. `deny("read_all:hr-attendance")` models an
 * actor without the all-scope grant, so the scope resolver decides.
 */
export class FakePermissionChecker implements PermissionChecker {
  private _denied = new Set<string>()
  checks: { key: string; orgId?: string; resourceId?: string }[] = []
  deny(key: string) {
    this._denied.add(key)
  }
  allow(key: string) {
    this._denied.delete(key)
  }
  setAllow(allow: boolean) {
    if (allow) this._denied.clear()
    else this._denied.add("*")
  }
  async check(
    _subject: { userId: string },
    key: Parameters<PermissionChecker["check"]>[1],
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    if (this._denied.has("*")) return false
    return !this._denied.has(key)
  }
}

export class FakeModuleGate implements ModuleGate {
  private _states: Record<string, string>
  constructor(
    states: Record<string, string> = {
      hr_attendance: "enabled",
      hr_core: "enabled",
    }
  ) {
    this._states = states
  }
  setState(module: string, state: string) {
    this._states[module] = state
  }
  async getModuleStates(
    _orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>> {
    return this._states as Partial<Record<ProductModuleKey, ModuleState>>
  }
}

/**
 * Fake scope resolver (D-EMP-8). Defaults to "all" with no linked
 * employee row; tests set a scope + employeeId to exercise
 * "own" / "direct-reports".
 */
export class FakeScopeResolver implements ScopeResolver {
  private _scope: AttendanceScope = "all"
  private _employeeId: string | null = null
  setScope(scope: AttendanceScope, employeeId: string | null = null) {
    this._scope = scope
    this._employeeId = employeeId
  }
  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: AttendanceScope; employeeId: string | null }> {
    return { scope: this._scope, employeeId: this._employeeId }
  }
}
