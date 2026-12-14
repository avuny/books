import { fail, ok, type Result } from "@avuny/utils"
import type {
  AttendanceErrorCode,
  AttendanceRecordDto,
  AttendanceRecordOffsetListQuery,
  AttendanceRecordOffsetListResponse,
  ClockInInput,
  ClockOutInput,
} from "@avuny/contracts/attendance"
import type {
  EmployeeDto,
  EmployeeErrorCode,
} from "@avuny/contracts/employee"
import type {
  ExpenseClaimDto,
  ExpenseClaimOffsetListQuery,
  ExpenseClaimOffsetListResponse,
  ExpenseEmployeeBalanceDto,
  ExpenseEmployeeBalanceQuery,
  ExpenseErrorCode,
} from "@avuny/contracts/expenses"
import type {
  CreateLeaveRequestInput,
  LeaveBalanceDto,
  LeaveBalanceOffsetListQuery,
  LeaveBalanceOffsetListResponse,
  LeaveErrorCode,
  LeaveRequestDto,
  LeaveRequestOffsetListQuery,
  LeaveRequestOffsetListResponse,
} from "@avuny/contracts/leave"
import type { ModuleState, ProductModuleKey } from "@avuny/contracts"
import type {
  HrEmployee,
  HrProfileChangeRequest,
  NewHrProfileChangeRequest,
  Tx,
} from "@avuny/db"
import type {
  ProfileChangeRequestListFilters,
  ProfileChangeRequestPatch,
} from "./self-service.repository.js"
import type { ActivityLogOptions } from "../activity-log/index.js"
import type {
  ActivityLog,
  ActivityLogEntry,
  AttendancePort,
  EmployeePort,
  ExpensesPort,
  LeavePort,
  MemberLinkResolver,
  ModuleGate,
  PermissionChecker,
  SelfServiceRepository,
} from "./self-service.types.js"

export const SELF_SERVICE_TEST_NOW = new Date("2026-01-01T00:00:00Z")

export function makeProfileChangeRequestRow(
  overrides: Partial<HrProfileChangeRequest> = {}
): HrProfileChangeRequest {
  return {
    id: "profile-change-request-1",
    orgId: "org-1",
    employeeId: "employee-1",
    field: "firstNameEn",
    proposedValue: "Ada",
    requestedBy: "actor-1",
    status: "PENDING",
    decidedBy: null,
    decisionNote: null,
    decidedAt: null,
    createdAt: SELF_SERVICE_TEST_NOW,
    updatedAt: SELF_SERVICE_TEST_NOW,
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
    userId: "actor-1",
    partyId: null,
    createdAt: SELF_SERVICE_TEST_NOW,
    updatedAt: SELF_SERVICE_TEST_NOW,
    deletedAt: null,
    ...overrides,
  }
}

export function makeLeaveRequestDto(
  overrides: Partial<LeaveRequestDto> = {}
): LeaveRequestDto {
  return {
    id: "leave-request-1",
    orgId: "org-1",
    employeeId: "employee-1",
    leaveTypeId: "leave-type-1",
    startDate: "2026-02-02",
    endDate: "2026-02-02",
    startHalfDay: false,
    endHalfDay: false,
    daysHalfUnits: 2,
    status: "PENDING",
    requestedBy: "actor-1",
    approvers: [],
    currentApproverId: null,
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    reason: "Annual leave",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

export function makeLeaveBalanceDto(
  overrides: Partial<LeaveBalanceDto> = {}
): LeaveBalanceDto {
  return {
    employeeId: "employee-1",
    leaveTypeId: "leave-type-1",
    balanceHalfUnits: 20,
    accruedHalfUnits: 20,
    usedHalfUnits: 0,
    asOfDate: "2026-01-01",
    ...overrides,
  }
}

export function makeAttendanceRecordDto(
  overrides: Partial<AttendanceRecordDto> = {}
): AttendanceRecordDto {
  return {
    id: "attendance-record-1",
    orgId: "org-1",
    employeeId: "employee-1",
    workDate: "2026-01-01",
    checkInAt: "2026-01-01T08:00:00.000Z",
    checkOutAt: null,
    source: "WEB",
    status: "OPEN",
    shiftId: null,
    lateMinutes: null,
    earlyMinutes: null,
    workedMinutes: null,
    overtimeMinutes: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseClaimDto(
  overrides: Partial<ExpenseClaimDto> = {}
): ExpenseClaimDto {
  return {
    id: "expense-claim-1",
    orgId: "org-1",
    employeeId: "employee-1",
    currency: "USD",
    totalAmountMinor: "15000",
    status: "DRAFT",
    lines: [],
    note: null,
    requestedBy: "actor-1",
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    reimbursedAt: null,
    reimbursementMethod: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

export function makeExpenseEmployeeBalanceDto(
  overrides: Partial<ExpenseEmployeeBalanceDto> = {}
): ExpenseEmployeeBalanceDto {
  return {
    employeeId: "employee-1",
    currency: "USD",
    openClaimsMinor: "15000",
    unreimbursedApprovedMinor: "0",
    openAdvancesMinor: "0",
    openLoansMinor: "0",
    asOfDate: "2026-01-01",
    ...overrides,
  }
}

export function makeEmployeeDto(
  overrides: Partial<EmployeeDto> = {}
): EmployeeDto {
  return {
    id: "employee-1",
    orgId: "org-1",
    code: "HR-EMP-000001",
    status: "ACTIVE",
    firstNameEn: "Ada",
    lastNameEn: "Lovelace",
    firstNameAr: "أدا",
    lastNameAr: "لوفليس",
    nationalId: "••••••••••••••0001",
    birthDate: null,
    hireDate: "2026-01-01",
    terminationDate: null,
    departmentId: null,
    positionId: null,
    branchId: null,
    managerId: null,
    userId: "actor-1",
    partyId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

type Initial = {
  changeRequests?: HrProfileChangeRequest[]
}

/**
 * In-memory SelfServiceRepository for unit tests: org-scoped, ordered
 * newest-first; list filtering and the canDisable counts mirror the
 * Drizzle repository.
 */
export function createFakeSelfServiceRepository(
  initial: Initial = {}
): SelfServiceRepository & {
  changeRequests: Map<string, HrProfileChangeRequest>
} {
  const changeRequests = new Map<string, HrProfileChangeRequest>(
    (initial.changeRequests ?? []).map((r) => [r.id, { ...r }])
  )
  let seq = 100

  const paginate = <T,>(rows: T[], page: number, pageSize: number) => ({
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
    total: rows.length,
  })

  const repo: SelfServiceRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async insertProfileChangeRequest(
      orgId: string,
      values: Omit<NewHrProfileChangeRequest, "id" | "orgId">,
      _tx?: Tx
    ): Promise<HrProfileChangeRequest> {
      const row: HrProfileChangeRequest = {
        id: `profile-change-request-${seq++}`,
        orgId,
        employeeId: values.employeeId,
        field: values.field,
        proposedValue: values.proposedValue,
        requestedBy: values.requestedBy,
        status: values.status ?? "PENDING",
        decidedBy: values.decidedBy ?? null,
        decisionNote: values.decisionNote ?? null,
        decidedAt: values.decidedAt ?? null,
        createdAt: SELF_SERVICE_TEST_NOW,
        updatedAt: SELF_SERVICE_TEST_NOW,
      }
      changeRequests.set(row.id, row)
      return { ...row }
    },

    async findProfileChangeRequestById(
      orgId: string,
      id: string,
      _tx?: Tx
    ): Promise<HrProfileChangeRequest | null> {
      const row = changeRequests.get(id)
      if (!row || row.orgId !== orgId) return null
      return { ...row }
    },

    async listProfileChangeRequests(
      orgId: string,
      filters: ProfileChangeRequestListFilters,
      _tx?: Tx
    ): Promise<{ rows: HrProfileChangeRequest[]; total: number }> {
      const filtered = [...changeRequests.values()]
        .filter((r) => r.orgId === orgId)
        .filter((r) => !filters.employeeId || r.employeeId === filters.employeeId)
        .filter((r) => !filters.status || r.status === filters.status)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id)
        )
      return paginate(
        filtered.map((r) => ({ ...r })),
        filters.page,
        filters.pageSize
      )
    },

    async updateProfileChangeRequest(
      orgId: string,
      id: string,
      patch: ProfileChangeRequestPatch,
      _tx?: Tx
    ): Promise<HrProfileChangeRequest | null> {
      const row = changeRequests.get(id)
      if (!row || row.orgId !== orgId) return null
      const updated: HrProfileChangeRequest = {
        ...row,
        ...patch,
        updatedAt: SELF_SERVICE_TEST_NOW,
      }
      changeRequests.set(id, updated)
      return { ...updated }
    },

    async countDraftChangeRequests(orgId: string, _tx?: Tx): Promise<number> {
      return [...changeRequests.values()].filter(
        (r) => r.orgId === orgId && r.status === "DRAFT"
      ).length
    },

    async countPendingChangeRequests(
      orgId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...changeRequests.values()].filter(
        (r) => r.orgId === orgId && r.status === "PENDING"
      ).length
    },

    async countPendingChangeRequestsForEmployee(
      orgId: string,
      employeeId: string,
      _tx?: Tx
    ): Promise<number> {
      return [...changeRequests.values()].filter(
        (r) =>
          r.orgId === orgId &&
          r.employeeId === employeeId &&
          r.status === "PENDING"
      ).length
    },
  }

  return Object.assign(repo, { changeRequests })
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  /** Every successful call with its options, for `required`-mode assertions. */
  readonly calls: { entry: ActivityLogEntry; opts?: ActivityLogOptions }[] = []
  /**
   * Set to make the next `required` call throw once, recording
   * nothing (sensitive-read audit failure, D-SEC-3). Best-effort
   * state-change entries never throw, mirroring the production
   * port, whose best-effort mode swallows write failures.
   */
  failNext = false

  async log(entry: ActivityLogEntry, opts?: ActivityLogOptions): Promise<void> {
    if (this.failNext && opts?.required) {
      this.failNext = false
      throw new Error("FakeActivityLog: failNext")
    }
    this.entries.push(entry)
    this.calls.push({ entry, opts })
  }
}

/**
 * Per-key permission fake (expenses precedent). With no denied keys,
 * every check passes. `deny("read:hr-self")` models an actor without
 * the self-service grant.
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
      hr_self_service: "enabled",
      hr_core: "enabled",
      hr_leave: "enabled",
      hr_attendance: "enabled",
      hr_expenses: "enabled",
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
 * Member-link fake: `setLinkedEmployee(row | null)` models a linked /
 * unlinked member. Defaults to the standard linked employee row.
 */
export class FakeMemberLinkResolver implements MemberLinkResolver {
  private _linked: HrEmployee | null = makeEmployeeRow()
  setLinkedEmployee(row: HrEmployee | null) {
    this._linked = row
  }
  async resolveLinkedEmployee(
    _orgId: string,
    _actorId: string
  ): Promise<HrEmployee | null> {
    return this._linked ? { ...this._linked } : null
  }
}

type LeaveResult<T> = Result<T, LeaveErrorCode | "ROLE_PERMISSION_DENIED">

/**
 * Leave port fake: in-memory requests/balances, narrowed by the
 * employee id the service passes (never by a client parameter).
 * `failNextWith` makes the next call of any method fail with the given
 * code, modelling an owning-service denial surfacing unchanged.
 */
export class FakeLeavePort implements LeavePort {
  requests: LeaveRequestDto[] = [makeLeaveRequestDto()]
  balances: LeaveBalanceDto[] = [makeLeaveBalanceDto()]
  calls: Array<{ method: string; employeeId?: string }> = []
  private _failNext: LeaveErrorCode | null = null
  failNextWith(code: LeaveErrorCode) {
    this._failNext = code
  }
  private _fail<T>(): LeaveResult<T> | null {
    if (!this._failNext) return null
    const code = this._failNext
    this._failNext = null
    return fail({ error: code, msg: `Leave failed with ${code}` })
  }
  private _page<T>(rows: T[], page: number, pageSize: number) {
    return {
      items: rows.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total: rows.length,
    }
  }
  async listLeaveRequests(
    _actorId: string,
    _orgId: string,
    query: LeaveRequestOffsetListQuery
  ): Promise<LeaveResult<LeaveRequestOffsetListResponse>> {
    this.calls.push({ method: "listLeaveRequests", employeeId: query.employeeId })
    const failed = this._fail<LeaveRequestOffsetListResponse>()
    if (failed) return failed
    const rows = this.requests.filter(
      (r) =>
        (!query.employeeId || r.employeeId === query.employeeId) &&
        (!query.status || r.status === query.status) &&
        (!query.leaveTypeId || r.leaveTypeId === query.leaveTypeId)
    )
    return ok({ data: this._page(rows, query.page, query.pageSize), msg: "Leave requests retrieved" })
  }
  async listLeaveBalances(
    _actorId: string,
    _orgId: string,
    query: LeaveBalanceOffsetListQuery
  ): Promise<LeaveResult<LeaveBalanceOffsetListResponse>> {
    this.calls.push({ method: "listLeaveBalances", employeeId: query.employeeId })
    const failed = this._fail<LeaveBalanceOffsetListResponse>()
    if (failed) return failed
    const rows = this.balances.filter(
      (b) =>
        b.employeeId === query.employeeId &&
        (!query.leaveTypeId || b.leaveTypeId === query.leaveTypeId)
    )
    return ok({ data: this._page(rows, query.page, query.pageSize), msg: "Leave balances retrieved" })
  }
  async createLeaveRequest(
    actorId: string,
    _orgId: string,
    input: CreateLeaveRequestInput
  ): Promise<LeaveResult<LeaveRequestDto>> {
    this.calls.push({ method: "createLeaveRequest", employeeId: input.employeeId })
    const failed = this._fail<LeaveRequestDto>()
    if (failed) return failed
    const created = makeLeaveRequestDto({
      id: `leave-request-${this.requests.length + 1}`,
      employeeId: input.employeeId,
      leaveTypeId: input.leaveTypeId,
      startDate: input.startDate,
      endDate: input.endDate,
      startHalfDay: input.startHalfDay ?? false,
      endHalfDay: input.endHalfDay ?? false,
      reason: input.reason,
      requestedBy: actorId,
      status: "DRAFT",
    })
    this.requests.push(created)
    return ok({ data: created, msg: "Leave request created" })
  }
}

type AttendanceResult<T> = Result<T, AttendanceErrorCode | "ROLE_PERMISSION_DENIED">

/**
 * Attendance port fake: in-memory records; clock-in appends an OPEN
 * record, clock-out closes the record by id.
 */
export class FakeAttendancePort implements AttendancePort {
  records: AttendanceRecordDto[] = [makeAttendanceRecordDto()]
  calls: Array<{ method: string; employeeId?: string; recordId?: string }> = []
  private _failNext: AttendanceErrorCode | null = null
  failNextWith(code: AttendanceErrorCode) {
    this._failNext = code
  }
  private _fail<T>(): AttendanceResult<T> | null {
    if (!this._failNext) return null
    const code = this._failNext
    this._failNext = null
    return fail({ error: code, msg: `Attendance failed with ${code}` })
  }
  private _page<T>(rows: T[], page: number, pageSize: number) {
    return {
      items: rows.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total: rows.length,
    }
  }
  async listRecords(
    _actorId: string,
    _orgId: string,
    query: AttendanceRecordOffsetListQuery
  ): Promise<AttendanceResult<AttendanceRecordOffsetListResponse>> {
    this.calls.push({ method: "listRecords", employeeId: query.employeeId })
    const failed = this._fail<AttendanceRecordOffsetListResponse>()
    if (failed) return failed
    const rows = this.records.filter(
      (r) =>
        (!query.employeeId || r.employeeId === query.employeeId) &&
        (!query.status || r.status === query.status)
    )
    return ok({ data: this._page(rows, query.page, query.pageSize), msg: "Attendance records retrieved" })
  }
  async clockIn(
    _actorId: string,
    _orgId: string,
    input: ClockInInput
  ): Promise<AttendanceResult<AttendanceRecordDto>> {
    this.calls.push({ method: "clockIn", employeeId: input.employeeId })
    const failed = this._fail<AttendanceRecordDto>()
    if (failed) return failed
    const created = makeAttendanceRecordDto({
      id: `attendance-record-${this.records.length + 1}`,
      employeeId: input.employeeId,
      workDate: input.workDate,
      checkInAt: input.checkInAt,
      source: input.source ?? "WEB",
      status: "OPEN",
    })
    this.records.push(created)
    return ok({ data: created, msg: "Clocked in" })
  }
  async clockOut(
    _actorId: string,
    _orgId: string,
    recordId: string,
    input: ClockOutInput
  ): Promise<AttendanceResult<AttendanceRecordDto>> {
    this.calls.push({ method: "clockOut", recordId })
    const failed = this._fail<AttendanceRecordDto>()
    if (failed) return failed
    const record = this.records.find((r) => r.id === recordId)
    if (!record) {
      return fail({
        error: "HR_ATTENDANCE_RECORD_NOT_FOUND",
        msg: "Attendance record not found",
      })
    }
    const closed: AttendanceRecordDto = {
      ...record,
      status: "CLOSED",
      checkOutAt: input.checkOutAt,
      workedMinutes: 480,
    }
    this.records = this.records.map((r) => (r.id === recordId ? closed : r))
    return ok({ data: closed, msg: "Clocked out" })
  }
}

type ExpensesResult<T> = Result<T, ExpenseErrorCode | "ROLE_PERMISSION_DENIED">

/** Expenses port fake: in-memory claims + one balance per employee. */
export class FakeExpensesPort implements ExpensesPort {
  claims: ExpenseClaimDto[] = [makeExpenseClaimDto()]
  balances: ExpenseEmployeeBalanceDto[] = [makeExpenseEmployeeBalanceDto()]
  calls: Array<{ method: string; employeeId?: string }> = []
  private _failNext: ExpenseErrorCode | null = null
  failNextWith(code: ExpenseErrorCode) {
    this._failNext = code
  }
  private _fail<T>(): ExpensesResult<T> | null {
    if (!this._failNext) return null
    const code = this._failNext
    this._failNext = null
    return fail({ error: code, msg: `Expenses failed with ${code}` })
  }
  async listExpenseClaims(
    _actorId: string,
    _orgId: string,
    query: ExpenseClaimOffsetListQuery
  ): Promise<ExpensesResult<ExpenseClaimOffsetListResponse>> {
    this.calls.push({ method: "listExpenseClaims", employeeId: query.employeeId })
    const failed = this._fail<ExpenseClaimOffsetListResponse>()
    if (failed) return failed
    const rows = this.claims.filter(
      (c) => !query.employeeId || c.employeeId === query.employeeId
    )
    return ok({
      data: {
        items: rows.slice((query.page - 1) * query.pageSize, query.page * query.pageSize),
        page: query.page,
        pageSize: query.pageSize,
        total: rows.length,
      },
      msg: "Expense claims retrieved",
    })
  }
  async getExpenseEmployeeBalance(
    _actorId: string,
    _orgId: string,
    query: ExpenseEmployeeBalanceQuery
  ): Promise<ExpensesResult<ExpenseEmployeeBalanceDto>> {
    this.calls.push({ method: "getExpenseEmployeeBalance", employeeId: query.employeeId })
    const failed = this._fail<ExpenseEmployeeBalanceDto>()
    if (failed) return failed
    const balance = this.balances.find((b) => b.employeeId === query.employeeId)
    if (!balance) {
      return fail({
        error: "HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND",
        msg: "Employee not found",
      })
    }
    return ok({ data: balance, msg: "Expense balance retrieved" })
  }
}

type EmployeeResult<T> = Result<T, EmployeeErrorCode | "ROLE_PERMISSION_DENIED">

/**
 * Employee port fake: `get` returns the canned profile DTO for the
 * linked employee id and 404s for any other id (own-scope shape).
 */
export class FakeEmployeePort implements EmployeePort {
  profile: EmployeeDto = makeEmployeeDto()
  calls: Array<{ method: string; id?: string }> = []
  async get(
    _actorId: string,
    _orgId: string,
    id: string
  ): Promise<EmployeeResult<EmployeeDto>> {
    this.calls.push({ method: "get", id })
    if (id !== this.profile.id) {
      return fail({ error: "HR_EMPLOYEE_NOT_FOUND", msg: "Employee not found" })
    }
    return ok({ data: { ...this.profile }, msg: "Employee retrieved" })
  }
}
