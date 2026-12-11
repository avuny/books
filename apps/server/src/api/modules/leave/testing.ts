import type {
  HrAttendanceRecord,
  HrEmployee,
  HrHoliday,
  HrHolidayCalendar,
  HrLeaveLedger,
  HrLeavePolicy,
  HrLeaveRequest,
  HrLeaveType,
  HrShift,
  HrShiftAssignment,
  NewHrLeaveLedger,
  NewHrLeavePolicy,
  NewHrLeaveRequest,
  NewHrLeaveType,
  Tx,
} from "@avuny/db"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type {
  LeaveLedgerHalfUnitSums,
  LeaveLedgerListFilters,
  LeavePolicyListFilters,
  LeavePolicyPatch,
  LeaveReportBalance,
  LeaveReportFilter,
  LeaveRepository,
  LeaveRequestListFilters,
  LeaveRequestPatch,
  LeaveTypeListFilters,
  LeaveTypePatch,
} from "./leave.repository.js"
import { computeBalance, rangesOverlap } from "./leave.rules.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  LeaveScope,
  ModuleGate,
  PermissionChecker,
  ScopeResolver,
} from "./leave.types.js"

export const LEAVE_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeLeaveTypeRow(
  overrides: Partial<HrLeaveType> = {}
): HrLeaveType {
  return {
    id: "leave-type-1",
    orgId: "org-1",
    code: "ANNUAL",
    status: "ACTIVE",
    nameEn: "Annual leave",
    nameAr: "إجازة سنوية",
    paid: true,
    requiresAttachment: false,
    maxConsecutiveDays: 30,
    accrualRuleRef: null,
    carryOverRule: { mode: "NONE" },
    restriction: {},
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeLeavePolicyRow(
  overrides: Partial<HrLeavePolicy> = {}
): HrLeavePolicy {
  return {
    id: "leave-policy-1",
    orgId: "org-1",
    leaveTypeId: "leave-type-1",
    gradeId: null,
    branchId: null,
    contractType: null,
    // Drizzle numeric(10, 2) parses to a string; test rows use the
    // stored shape (TEST figures, never statutory figures — H9).
    // Entitlement is 21 days = 42 half-day units.
    entitlementDays: "21.00",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeLeaveRequestRow(
  overrides: Partial<HrLeaveRequest> = {}
): HrLeaveRequest {
  return {
    id: "leave-request-1",
    orgId: "org-1",
    employeeId: "employee-1",
    leaveTypeId: "leave-type-1",
    startDate: "2026-01-05",
    endDate: "2026-01-09",
    halfDayStart: false,
    halfDayEnd: false,
    daysComputed: "5.00",
    status: "DRAFT",
    requestedBy: "actor-1",
    approverChain: [],
    reason: "Family trip",
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeLeaveLedgerEntryRow(
  overrides: Partial<HrLeaveLedger> = {}
): HrLeaveLedger {
  return {
    id: "ledger-1",
    orgId: "org-1",
    employeeId: "employee-1",
    leaveTypeId: "leave-type-1",
    kind: "ACCRUAL",
    days: "1.75",
    effectiveDate: "2026-01-01",
    period: "2026-01",
    requestId: null,
    reason: "Monthly accrual",
    idempotencyKey: "org-1:employee-1:leave-type-1:2026-01",
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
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
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

/** Shift rows the fake keeps so day-count tests can set weekly-off days. */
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
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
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
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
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
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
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
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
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
    createdAt: LEAVE_TEST_NOW,
    updatedAt: LEAVE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

type Initial = {
  types?: HrLeaveType[]
  policies?: HrLeavePolicy[]
  requests?: HrLeaveRequest[]
  ledger?: HrLeaveLedger[]
  employees?: HrEmployee[]
  shifts?: HrShift[]
  assignments?: HrShiftAssignment[]
  calendars?: HrHolidayCalendar[]
  holidays?: HrHoliday[]
  records?: HrAttendanceRecord[]
}

/**
 * In-memory LeaveRepository for unit tests: org-scoped, soft-delete
 * aware; list filtering, ordering, overlap checks and the ledger sums
 * mirror the Drizzle repository.
 */
export function createFakeLeaveRepository(
  initial: Initial = {}
): LeaveRepository & {
  types: Map<string, HrLeaveType>
  policies: Map<string, HrLeavePolicy>
  requests: Map<string, HrLeaveRequest>
  ledger: Map<string, HrLeaveLedger>
  employees: Map<string, HrEmployee>
  shifts: Map<string, HrShift>
  assignments: Map<string, HrShiftAssignment>
  calendars: Map<string, HrHolidayCalendar>
  holidays: Map<string, HrHoliday>
  records: Map<string, HrAttendanceRecord>
  timezone: string
} {
  const types = new Map<string, HrLeaveType>(
    (initial.types ?? []).map((r) => [r.id, { ...r }])
  )
  const policies = new Map<string, HrLeavePolicy>(
    (initial.policies ?? []).map((r) => [r.id, { ...r }])
  )
  const requests = new Map<string, HrLeaveRequest>(
    (initial.requests ?? []).map((r) => [r.id, { ...r }])
  )
  const ledger = new Map<string, HrLeaveLedger>(
    (initial.ledger ?? []).map((r) => [r.id, { ...r }])
  )
  const employees = new Map<string, HrEmployee>(
    (initial.employees ?? []).map((r) => [r.id, { ...r }])
  )
  const shifts = new Map<string, HrShift>(
    (initial.shifts ?? []).map((r) => [r.id, { ...r }])
  )
  const assignments = new Map<string, HrShiftAssignment>(
    (initial.assignments ?? []).map((r) => [r.id, { ...r }])
  )
  const calendars = new Map<string, HrHolidayCalendar>(
    (initial.calendars ?? []).map((r) => [r.id, { ...r }])
  )
  const holidays = new Map<string, HrHoliday>(
    (initial.holidays ?? []).map((r) => [r.id, { ...r }])
  )
  const records = new Map<string, HrAttendanceRecord>(
    (initial.records ?? []).map((r) => [r.id, { ...r }])
  )
  let seq = 100
  // The org time zone the fake reports.
  const state = { timezone: "UTC" }

  const aliveTypes = (orgId: string) =>
    [...types.values()].filter((r) => r.orgId === orgId && r.deletedAt === null)
  const alivePolicies = (orgId: string) =>
    [...policies.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveRequests = (orgId: string) =>
    [...requests.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )
  const aliveLedger = (orgId: string) =>
    [...ledger.values()].filter((r) => r.orgId === orgId)
  const aliveEmployees = (orgId: string) =>
    [...employees.values()].filter(
      (r) => r.orgId === orgId && r.deletedAt === null
    )

  const paginate = <T,>(rows: T[], page: number, pageSize: number) => ({
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
  })

  const repo: LeaveRepository = {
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

    async listActiveEmployeeIds(
      orgId: string,
      opts: { employeeIds?: string[]; limit: number },
      _tx?: Tx
    ): Promise<string[]> {
      return aliveEmployees(orgId)
        .filter((r) => r.status === "ACTIVE")
        .filter((r) => !opts.employeeIds || opts.employeeIds.includes(r.id))
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id)
        )
        .slice(0, opts.limit)
        .map((r) => r.id)
    },

    async findAssignmentInForce(
      orgId: string,
      employeeId: string,
      workDate: string,
      _tx?: Tx
    ): Promise<HrShiftAssignment | null> {
      const found = [...assignments.values()]
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.deletedAt === null &&
            r.employeeId === employeeId
        )
        .filter(
          (r) =>
            r.effectiveFrom <= workDate &&
            (r.effectiveTo === null || r.effectiveTo >= workDate)
        )
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      return found[0] ? { ...found[0] } : null
    },

    async findShiftById(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrShift | null> {
      const row = shifts.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findHolidaysOnDate(
      orgId: string,
      date: string,
      _tx?: Tx
    ): Promise<Array<{ date: string; paid: boolean }>> {
      return [...holidays.values()]
        .filter((r) => r.orgId === orgId && r.deletedAt === null)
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

    async findHolidaysInRange(
      orgId: string,
      fromDate: string,
      toDate: string,
      _tx?: Tx
    ): Promise<Array<{ date: string; paid: boolean }>> {
      return [...holidays.values()]
        .filter((r) => r.orgId === orgId && r.deletedAt === null)
        .filter((r) => r.date >= fromDate && r.date <= toDate)
        .filter((r) => {
          const calendar = calendars.get(r.calendarId)
          return (
            calendar &&
            calendar.orgId === orgId &&
            calendar.deletedAt === null &&
            calendar.status === "ACTIVE"
          )
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((r) => ({ date: r.date, paid: r.paid }))
    },

    async findAttendanceRecordsInRange(
      orgId: string,
      employeeId: string,
      fromDate: string,
      toDate: string,
      _tx?: Tx
    ): Promise<Array<{ id: string; workDate: string; status: string }>> {
      return [...records.values()]
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.deletedAt === null &&
            r.employeeId === employeeId
        )
        .filter((r) => r.workDate >= fromDate && r.workDate <= toDate)
        .sort((a, b) => a.workDate.localeCompare(b.workDate))
        .map((r) => ({ id: r.id, workDate: r.workDate, status: r.status }))
    },

    async insertLeaveType(
      orgId: string,
      values: Omit<NewHrLeaveType, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrLeaveType> {
      const row: HrLeaveType = {
        id: `leave-type-${seq++}`,
        orgId,
        code: values.code,
        status: values.status ?? "DRAFT",
        nameEn: values.nameEn,
        nameAr: values.nameAr,
        paid: values.paid,
        requiresAttachment: values.requiresAttachment ?? false,
        maxConsecutiveDays: values.maxConsecutiveDays ?? null,
        accrualRuleRef: values.accrualRuleRef ?? null,
        carryOverRule: values.carryOverRule ?? { mode: "NONE" },
        restriction: values.restriction ?? {},
        createdAt: LEAVE_TEST_NOW,
        updatedAt: LEAVE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      types.set(row.id, row)
      return { ...row }
    },

    async findLeaveTypeById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrLeaveType | null> {
      const row = types.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findLeaveTypeByCode(
      orgId: string,
      code: string,
      _tx?: Tx
    ): Promise<HrLeaveType | null> {
      const row = aliveTypes(orgId).find((r) => r.code === code)
      return row ? { ...row } : null
    },

    async listLeaveTypes(
      orgId: string,
      filters: LeaveTypeListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrLeaveType[]; total: number }> {
      const q = filters.search?.toLowerCase()
      const filtered = aliveTypes(orgId)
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

    async updateLeaveType(
      orgId: string,
      id: string,
      patch: LeaveTypePatch,
      _tx?: Tx
    ): Promise<HrLeaveType | null> {
      const row = types.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLeaveType = {
        ...row,
        ...patch,
        updatedAt: LEAVE_TEST_NOW,
      }
      types.set(id, updated)
      return { ...updated }
    },

    async softDeleteLeaveType(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrLeaveType | null> {
      const row = types.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLeaveType = {
        ...row,
        deletedAt: LEAVE_TEST_NOW,
        updatedAt: LEAVE_TEST_NOW,
      }
      types.set(id, updated)
      return { ...updated }
    },

    async countLeavePoliciesForType(
      orgId: string,
      leaveTypeId: string,
      _tx?: Tx
    ): Promise<number> {
      return alivePolicies(orgId).filter((r) => r.leaveTypeId === leaveTypeId).length
    },

    async countLeaveRequestsForType(
      orgId: string,
      leaveTypeId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveRequests(orgId).filter((r) => r.leaveTypeId === leaveTypeId).length
    },

    async countLedgerEntriesForType(
      orgId: string,
      leaveTypeId: string,
      _tx?: Tx
    ): Promise<number> {
      return aliveLedger(orgId).filter((r) => r.leaveTypeId === leaveTypeId).length
    },

    async insertLeavePolicy(
      orgId: string,
      values: Omit<NewHrLeavePolicy, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrLeavePolicy> {
      const row: HrLeavePolicy = {
        id: `leave-policy-${seq++}`,
        orgId,
        leaveTypeId: values.leaveTypeId,
        gradeId: values.gradeId ?? null,
        branchId: values.branchId ?? null,
        contractType: values.contractType ?? null,
        entitlementDays: values.entitlementDays,
        effectiveFrom: values.effectiveFrom,
        effectiveTo: values.effectiveTo ?? null,
        createdAt: LEAVE_TEST_NOW,
        updatedAt: LEAVE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      policies.set(row.id, row)
      return { ...row }
    },

    async findLeavePolicyById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrLeavePolicy | null> {
      const row = policies.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findOverlappingPolicy(
      orgId: string,
      leaveTypeId: string,
      gradeId: string | null,
      branchId: string | null,
      contractType: string | null,
      effectiveFrom: string,
      effectiveTo: string | null,
      excludeId?: string,
      _tx?: Tx
    ): Promise<HrLeavePolicy | null> {
      const found = alivePolicies(orgId).find(
        (r) =>
          r.leaveTypeId === leaveTypeId &&
          r.gradeId === gradeId &&
          r.branchId === branchId &&
          r.contractType === contractType &&
          r.id !== excludeId &&
          rangesOverlap(
            r.effectiveFrom,
            r.effectiveTo ?? "9999-12-31",
            effectiveFrom,
            effectiveTo ?? "9999-12-31"
          )
      )
      return found ? { ...found } : null
    },

    async listLeavePolicies(
      orgId: string,
      filters: LeavePolicyListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrLeavePolicy[]; total: number }> {
      const filtered = alivePolicies(orgId)
        .filter((r) => !filters.leaveTypeId || r.leaveTypeId === filters.leaveTypeId)
        .filter((r) => !filters.gradeId || r.gradeId === filters.gradeId)
        .filter((r) => !filters.branchId || r.branchId === filters.branchId)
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

    async updateLeavePolicy(
      orgId: string,
      id: string,
      patch: LeavePolicyPatch,
      _tx?: Tx
    ): Promise<HrLeavePolicy | null> {
      const row = policies.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLeavePolicy = {
        ...row,
        ...patch,
        updatedAt: LEAVE_TEST_NOW,
      }
      policies.set(id, updated)
      return { ...updated }
    },

    async softDeleteLeavePolicy(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrLeavePolicy | null> {
      const row = policies.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLeavePolicy = {
        ...row,
        deletedAt: LEAVE_TEST_NOW,
        updatedAt: LEAVE_TEST_NOW,
      }
      policies.set(id, updated)
      return { ...updated }
    },

    async findActivePoliciesInForce(
      orgId: string,
      periodStart: string,
      periodEnd: string,
      _tx?: Tx
    ): Promise<HrLeavePolicy[]> {
      return alivePolicies(orgId)
        .filter(
          (r) =>
            r.effectiveFrom <= periodEnd &&
            (r.effectiveTo === null || r.effectiveTo >= periodStart)
        )
        .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
        .map((r) => ({ ...r }))
    },

    async insertLeaveRequest(
      orgId: string,
      values: Omit<NewHrLeaveRequest, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrLeaveRequest> {
      const row: HrLeaveRequest = {
        id: `leave-request-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        leaveTypeId: values.leaveTypeId,
        startDate: values.startDate,
        endDate: values.endDate,
        halfDayStart: values.halfDayStart ?? false,
        halfDayEnd: values.halfDayEnd ?? false,
        daysComputed: values.daysComputed,
        status: values.status ?? "DRAFT",
        requestedBy: values.requestedBy,
        approverChain: values.approverChain ?? [],
        reason: values.reason ?? null,
        decidedBy: values.decidedBy ?? null,
        decidedAt: values.decidedAt ?? null,
        decisionNote: values.decisionNote ?? null,
        createdAt: LEAVE_TEST_NOW,
        updatedAt: LEAVE_TEST_NOW,
        deletedAt: values.deletedAt ?? null,
      }
      requests.set(row.id, row)
      return { ...row }
    },

    async findLeaveRequestById(
      orgId: string,
      id: string,
      _tx?: Tx,
      _opts: { lock?: boolean } = {}
    ): Promise<HrLeaveRequest | null> {
      const row = requests.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      return { ...row }
    },

    async findOverlappingApprovedRequest(
      orgId: string,
      employeeId: string,
      startDate: string,
      endDate: string,
      excludeId?: string,
      _tx?: Tx
    ): Promise<HrLeaveRequest | null> {
      const found = aliveRequests(orgId).find(
        (r) =>
          r.employeeId === employeeId &&
          r.status === "APPROVED" &&
          r.id !== excludeId &&
          rangesOverlap(r.startDate, r.endDate, startDate, endDate)
      )
      return found ? { ...found } : null
    },

    async findApprovedRequestsInRange(
      orgId: string,
      employeeId: string,
      fromDate: string,
      toDate: string,
      _tx?: Tx
    ): Promise<HrLeaveRequest[]> {
      return aliveRequests(orgId)
        .filter((r) => r.employeeId === employeeId)
        .filter((r) => r.status === "APPROVED")
        .filter((r) => r.startDate <= toDate && r.endDate >= fromDate)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map((r) => ({ ...r }))
    },

    async listLeaveRequests(
      orgId: string,
      filters: LeaveRequestListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrLeaveRequest[]; total: number }> {
      const filtered = aliveRequests(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter(
          (r) => !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.leaveTypeId || r.leaveTypeId === filters.leaveTypeId)
        .filter((r) => !filters.status || r.status === filters.status)
        .filter((r) => !filters.startDateFrom || r.startDate >= filters.startDateFrom)
        .filter((r) => !filters.startDateTo || r.startDate <= filters.startDateTo)
        .sort(
          (a, b) =>
            b.startDate.localeCompare(a.startDate) ||
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async updateLeaveRequest(
      orgId: string,
      id: string,
      patch: LeaveRequestPatch,
      _tx?: Tx
    ): Promise<HrLeaveRequest | null> {
      const row = requests.get(id)
      if (!row || row.orgId !== orgId || row.deletedAt !== null) return null
      const updated: HrLeaveRequest = {
        ...row,
        ...patch,
        updatedAt: LEAVE_TEST_NOW,
      }
      requests.set(id, updated)
      return { ...updated }
    },

    async countDraftRequests(orgId: string, _tx?: Tx): Promise<number> {
      return aliveRequests(orgId).filter((r) => r.status === "DRAFT").length
    },

    async countPendingRequests(orgId: string, _tx?: Tx): Promise<number> {
      return aliveRequests(orgId).filter((r) => r.status === "PENDING").length
    },

    async insertLedgerEntry(
      orgId: string,
      values: Omit<NewHrLeaveLedger, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrLeaveLedger> {
      const row: HrLeaveLedger = {
        id: `ledger-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        leaveTypeId: values.leaveTypeId,
        kind: values.kind,
        days: values.days,
        effectiveDate: values.effectiveDate,
        period: values.period ?? null,
        requestId: values.requestId ?? null,
        reason: values.reason,
        idempotencyKey: values.idempotencyKey ?? null,
        createdAt: LEAVE_TEST_NOW,
        updatedAt: LEAVE_TEST_NOW,
      }
      ledger.set(row.id, row)
      return { ...row }
    },

    async findLedgerByIdempotencyKey(
      orgId: string,
      idempotencyKey: string,
      _tx?: Tx
    ): Promise<HrLeaveLedger | null> {
      const row = aliveLedger(orgId).find(
        (r) => r.idempotencyKey === idempotencyKey
      )
      return row ? { ...row } : null
    },

    async listLedgerEntries(
      orgId: string,
      filters: LeaveLedgerListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrLeaveLedger[]; total: number }> {
      const filtered = aliveLedger(orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter(
          (r) => !filters.employeeIds || filters.employeeIds.includes(r.employeeId)
        )
        .filter((r) => !filters.leaveTypeId || r.leaveTypeId === filters.leaveTypeId)
        .filter((r) => !filters.entryType || r.kind === filters.entryType)
        .filter((r) => !filters.effectiveFrom || r.effectiveDate >= filters.effectiveFrom)
        .filter((r) => !filters.effectiveTo || r.effectiveDate <= filters.effectiveTo)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(filtered.map((r) => ({ ...r })), filters.page, filters.pageSize)
    },

    async sumLedgerHalfUnitsByKind(
      orgId: string,
      employeeId: string,
      leaveTypeId: string,
      _tx?: Tx
    ): Promise<LeaveLedgerHalfUnitSums> {
      const sums: LeaveLedgerHalfUnitSums = {
        accrualHalfUnits: 0,
        usageHalfUnits: 0,
        adjustmentHalfUnits: 0,
        expiryHalfUnits: 0,
        carryOverHalfUnits: 0,
      }
      for (const row of aliveLedger(orgId)) {
        if (row.employeeId !== employeeId || row.leaveTypeId !== leaveTypeId)
          continue
        // numeric(10, 2) days -> integer half-day units (days * 2).
        const value = Math.round(Number.parseFloat(row.days) * 2)
        if (row.kind === "ACCRUAL") sums.accrualHalfUnits += value
        else if (row.kind === "USAGE") sums.usageHalfUnits += value
        else if (row.kind === "ADJUSTMENT") sums.adjustmentHalfUnits += value
        else if (row.kind === "EXPIRY") sums.expiryHalfUnits += value
        else if (row.kind === "CARRY_OVER") sums.carryOverHalfUnits += value
      }
      return sums
    },

    /* ------------------------------------------------- HR reports (#476) */

    async listApprovedLeaveForReport(
      orgId: string,
      filter: LeaveReportFilter & { from: string; to: string },
      _tx?: Tx
    ): Promise<{ employeeId: string; startDate: string; endDate: string }[]> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return []
      }
      return aliveRequests(orgId)
        .filter((r) => r.status === "APPROVED")
        .filter((r) => r.startDate <= filter.to && r.endDate >= filter.from)
        .filter(
          (r) =>
            filter.employeeIds === null ||
            filter.employeeIds.includes(r.employeeId)
        )
        .filter((r) => {
          const employee = employees.get(r.employeeId)
          if (
            !employee ||
            employee.orgId !== orgId ||
            employee.deletedAt !== null
          )
            return false
          if (filter.departmentId && employee.departmentId !== filter.departmentId)
            return false
          if (filter.branchId && employee.branchId !== filter.branchId)
            return false
          return true
        })
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map((r) => ({
          employeeId: r.employeeId,
          startDate: r.startDate,
          endDate: r.endDate,
        }))
    },

    async aggregateLeaveLiabilityForReport(
      orgId: string,
      filter: LeaveReportFilter & { asOf: string | null },
      _tx?: Tx
    ): Promise<LeaveReportBalance[]> {
      if (filter.employeeIds !== null && filter.employeeIds.length === 0) {
        return []
      }
      const counted = ["ACTIVE", "ON_LEAVE", "SUSPENDED"]
      const byEmployeeType = new Map<
        string,
        LeaveReportBalance & { daysByKind: Record<string, number> }
      >()
      for (const row of aliveLedger(orgId)) {
        if (filter.asOf && row.effectiveDate > filter.asOf) continue
        if (
          filter.employeeIds !== null &&
          !filter.employeeIds.includes(row.employeeId)
        )
          continue
        const type = types.get(row.leaveTypeId)
        if (
          !type ||
          type.orgId !== orgId ||
          type.deletedAt !== null ||
          type.status !== "ACTIVE"
        )
          continue
        const employee = employees.get(row.employeeId)
        if (
          !employee ||
          employee.orgId !== orgId ||
          employee.deletedAt !== null ||
          !counted.includes(employee.status)
        )
          continue
        if (filter.departmentId && employee.departmentId !== filter.departmentId)
          continue
        if (filter.branchId && employee.branchId !== filter.branchId) continue
        const key = `${row.employeeId}:${row.leaveTypeId}`
        let entry = byEmployeeType.get(key)
        if (!entry) {
          entry = {
            employeeId: row.employeeId,
            departmentId: employee.departmentId,
            leaveTypeId: row.leaveTypeId,
            leaveTypeNameEn: type.nameEn,
            leaveTypeNameAr: type.nameAr,
            balanceHalfUnits: 0,
            daysByKind: {},
          }
          byEmployeeType.set(key, entry)
        }
        entry.daysByKind[row.kind] =
          (entry.daysByKind[row.kind] ?? 0) + Number.parseFloat(row.days)
      }
      return [...byEmployeeType.values()].map(({ daysByKind, ...balance }) => {
        // numeric(10, 2) days -> integer half-day units (days * 2),
        // summed per kind first like the Drizzle aggregate.
        const halfUnits = (kind: string) =>
          Math.round((daysByKind[kind] ?? 0) * 2)
        const sums: LeaveLedgerHalfUnitSums = {
          accrualHalfUnits: halfUnits("ACCRUAL"),
          usageHalfUnits: halfUnits("USAGE"),
          adjustmentHalfUnits: halfUnits("ADJUSTMENT"),
          expiryHalfUnits: halfUnits("EXPIRY"),
          carryOverHalfUnits: halfUnits("CARRY_OVER"),
        }
        return {
          ...balance,
          balanceHalfUnits: computeBalance(sums).balanceHalfUnits,
        }
      })
    },
  }

  const fake = {
    ...repo,
    types,
    policies,
    requests,
    ledger,
    employees,
    shifts,
    assignments,
    calendars,
    holidays,
    records,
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
 * Per-key permission fake (attendance precedent). With no denied keys,
 * every check passes. `deny("read_all:hr-leave-request")` models an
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
      hr_leave: "enabled",
      hr_core: "enabled",
      hr_attendance: "enabled",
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
  private _scope: LeaveScope = "all"
  private _employeeId: string | null = null
  setScope(scope: LeaveScope, employeeId: string | null = null) {
    this._scope = scope
    this._employeeId = employeeId
  }
  async resolve(
    _actorId: string,
    _orgId: string
  ): Promise<{ scope: LeaveScope; employeeId: string | null }> {
    return { scope: this._scope, employeeId: this._employeeId }
  }
}
