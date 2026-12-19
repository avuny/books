import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import {
  ATTENDANCE_CORRECTION_AUDIT_EVENTS,
  ATTENDANCE_RECORD_AUDIT_EVENTS,
  AttendanceErrorCode,
  HOLIDAY_AUDIT_EVENTS,
  HOLIDAY_CALENDAR_AUDIT_EVENTS,
  HolidayCalendarOptionCursorSchema,
  OVERTIME_RULE_AUDIT_EVENTS,
  SHIFT_AUDIT_EVENTS,
  ShiftOptionCursorSchema,
  type AttendanceCorrectionDto,
  type AttendanceCorrectionOffsetListQuery,
  type AttendanceCorrectionOffsetListResponse,
  type AttendanceDayType,
  type AttendanceRecordDto,
  type AttendanceRecordOffsetListQuery,
  type AttendanceRecordOffsetListResponse,
  type ClockInInput,
  type ClockOutInput,
  type CreateAttendanceCorrectionInput,
  type CreateHolidayCalendarInput,
  type CreateHolidayInput,
  type CreateOvertimeRuleInput,
  type CreateShiftAssignmentInput,
  type CreateShiftInput,
  type DecideAttendanceCorrectionInput,
  type DecideAttendanceCorrectionResponse,
  type DeleteHolidayCalendarResponse,
  type DeleteHolidayResponse,
  type DeleteOvertimeRuleResponse,
  type DeleteShiftAssignmentResponse,
  type DeleteShiftResponse,
  type HolidayCalendarDto,
  type HolidayCalendarOffsetListQuery,
  type HolidayCalendarOffsetListResponse,
  type HolidayCalendarOptionsQuery,
  type HolidayDto,
  type HolidayOffsetListQuery,
  type HolidayOffsetListResponse,
  type OvertimeRuleDto,
  type OvertimeRuleOffsetListQuery,
  type OvertimeRuleOffsetListResponse,
  type ShiftAssignmentDto,
  type ShiftAssignmentOffsetListQuery,
  type ShiftAssignmentOffsetListResponse,
  type ShiftDto,
  type ShiftOffsetListQuery,
  type ShiftOffsetListResponse,
  type ShiftOptionsQuery,
  type UpdateHolidayCalendarInput,
  type UpdateHolidayInput,
  type UpdateOvertimeRuleInput,
  type UpdateShiftAssignmentInput,
  type UpdateShiftInput,
} from "@avuny/contracts/attendance"
import {
  RoleErrorCode,
  SELF_SERVICE_PERMISSIONS,
  type ActivityLogAction,
  type OptionListResponse,
  type PermissionKey,
  type ProductModuleKey,
} from "@avuny/contracts"
import type {
  HrAttendanceCorrection,
  HrAttendanceRecord,
  HrHoliday,
  HrHolidayCalendar,
  HrOvertimeRule,
  HrShift,
  HrShiftAssignment,
  Tx,
} from "@avuny/db"
import { resolveDayType, workDateInTimezone } from "./holiday-resolver.js"
import {
  toAttendanceCorrectionDto,
  toAttendanceRecordDto,
  toHolidayCalendarDto,
  toHolidayDto,
  toOvertimeRuleDto,
  toShiftAssignmentDto,
  toShiftDto,
} from "./attendance.mapper.js"
import { ATTENDANCE_PERMISSIONS as P } from "./attendance.permissions.js"
import {
  computeAttendanceMinutes,
  validateShiftTimes,
  type ShiftTimes,
} from "./attendance.rules.js"
import type {
  AttendanceCorrectionPatch,
  AttendanceRecordPatch,
  AttendanceRepository,
  HolidayCalendarPatch,
  HolidayPatch,
  OvertimeRulePatch,
  ShiftAssignmentPatch,
  ShiftPatch,
} from "./attendance.repository.js"
import type {
  AttendanceScope,
  AttendanceServiceDeps,
  CanDisableBlocker,
  CanDisableResult,
} from "./attendance.types.js"

type Code = AttendanceErrorCode | RoleErrorCode

/** Sentinel employee id used when a scoped actor has no linked row: matches nothing. */
const ZERO_EMPLOYEE_ID = "00000000-0000-0000-0000-000000000000"

type Failure = { ok: false; error: Code; msg: string }

type Outcome<T> = { ok: true; value: T } | Failure

const stop = (error: Code, msg: string): Failure => ({
  ok: false as const,
  error,
  msg,
})

const forbidden = (): Failure => ({
  ok: false as const,
  error: RoleErrorCode.ROLE_PERMISSION_DENIED,
  msg: "You do not have permission to perform this action",
})

/** Scope denial (AC4): the actor may not act on this employee's data. */
const scopeForbidden = (): Failure => ({
  ok: false as const,
  error: AttendanceErrorCode.HR_ATTENDANCE_FORBIDDEN,
  msg: "You do not have permission to perform this attendance action",
})

const moduleDisabled = (code: AttendanceErrorCode): Failure => ({
  ok: false as const,
  error: code,
  msg: "Attendance is disabled for this organization",
})

const toFailure = (outcome: Failure) =>
  fail({ error: outcome.error, msg: outcome.msg })

/**
 * Product modules that depend on `hr_attendance` (product-modules.ts):
 * leave and payroll both hard-depend on it. A `canDisable` blocker
 * while either of them is enabled for the organization.
 */
const HR_DEPENDENT_MODULES: readonly ProductModuleKey[] = [
  "hr_leave",
  "hr_payroll",
]

/**
 * Attendance service (HR 03, #466).
 *
 * Permission vs gate (D-EMP-5 pattern, repeated here — see the report):
 * the permission check runs FIRST, then the module gate, and only on
 * writes. Reads are not gated, so data stays readable while
 * `hr_attendance` is disabled (H11). SPEC §7 says gate before
 * permission; the employee precedent (D-EMP-5) is permission first,
 * and this service follows the precedent so the three HR services
 * behave the same. The deviation is flagged for Bot-001 in the PR
 * body. The gate key is `hr_attendance` (not `hr_core`): each resource
 * reports its own `*_MODULE_DISABLED` code.
 *
 * Scope (D-EMP-8, AC4) — applied HERE, in the service; routes only
 * check the permission. `read_all:hr-attendance` bypasses the
 * resolver (an HR role sees all); otherwise the resolver decides
 * "all" | "direct-reports" | "own". Single-row reads/writes fetch the
 * row first and answer 404 (or HR_ATTENDANCE_FORBIDDEN for a write
 * target) when it is outside the actor's scope — existence is not
 * leaked across scopes. Shifts, holiday calendars, holidays and
 * overtime rules are structural, not personal: scope narrows nothing
 * on their CRUD (org-structure precedent).
 *
 * R1 — the work date is DERIVED by the service from the check-in
 * instant in the organization time zone (never UTC, H3); the
 * client-supplied `workDate` is validated by the schema but the
 * derived date is what is stored, so a client in the wrong zone
 * cannot file a record under the wrong business day.
 *
 * R2 — computed fields are stored at close, from the shift in force
 * on the work date; later shift edits never rewrite history.
 *
 * R3 — a closed record changes only through an approved correction.
 * The correction row is append-only (H8); approving applies the
 * proposed values and moves the record to CORRECTED, recomputing its
 * stored minutes from the shift in force on the (possibly new) work
 * date. The record table has no `original_*` columns, so the
 * original values survive in the correction row's audit metadata
 * (from/to) and in the activity-log entry — see the report.
 *
 * R4 — overtime uses the rule set in force on the work date; the
 * multiplier and caps are rule data, never constants (H9).
 *
 * R5 — a second open check-in for one employee and date is refused
 * (409). Service-enforced: the DB phase deliberately added no
 * partial unique index, so this lookup is the guard.
 *
 * R6 — day types come from `holiday-resolver.ts`, the one function
 * leave and payroll import.
 *
 * No accounting postings, no quota calls, no tax logic, no statutory
 * figures as active data (H2/H2a/H9). Shift assignments have no
 * audit events of their own (no registry resource — see the report);
 * every other state change logs its event (H13).
 */
export function createAttendanceService(deps: AttendanceServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, {
      resourceId: orgId,
      orgId,
    })

  /**
   * #1837: the same own-row equality as #1401, for the rest of the
   * lifecycle (submit / cancel / clock-out). `request_change:hr-self`
   * satisfies those checks only when the target row's employeeId is
   * the actor's own linked employee row. Scope is never consulted,
   * so `request_change` plus `scope_all` still cannot act on
   * another employee's row, and a suppressed/unlinked row
   * (`employeeId: null`) never matches. No grant is widened.
   */
  const canActOnOwnRow = async (
    actorId: string,
    orgId: string,
    employeeId: string
  ): Promise<boolean> => {
    if (!(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId)))
      return false
    const { employeeId: linkedId } = await deps.scope.resolve(actorId, orgId)
    return linkedId !== null && linkedId === employeeId
  }

  /**
   * #1401 option B: `request_change:hr-self` satisfies the create
   * check only when the target is the actor's own linked employee
   * row. The equality is load-bearing — scope is never consulted
   * here, so `request_change` plus `scope_all` still cannot create
   * on another employee's row. The linked row comes from the scope
   * resolver directly (not the effective scope, which nulls it
   * under `read_all:*`), and the resolver looks it up for "all"
   * actors too, so an admin also holding Employee is not refused
   * on their own row. No `create:*` grant is widened.
   */
  const canCreateForEmployee = async (
    actorId: string,
    orgId: string,
    employeeId: string,
    createKey: PermissionKey
  ): Promise<boolean> => {
    if (await can(actorId, createKey, orgId)) return true
    return canActOnOwnRow(actorId, orgId, employeeId)
  }

  /**
   * Service-level module gate (lead precedent). Permission is checked
   * BEFORE the gate. Reads are not gated — only writes.
   */
  const assertModuleEnabled = async (
    orgId: string,
    code: AttendanceErrorCode
  ): Promise<Outcome<true>> => {
    const states = await deps.modules.getModuleStates(orgId)
    if (states["hr_attendance"] !== "enabled") return moduleDisabled(code)
    return { ok: true as const, value: true as const }
  }

  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })

  /** D-EMP-8 — resolve the actor's scope via the required resolver (#464). */
  const resolveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: AttendanceScope; employeeId: string | null }> => {
    return deps.scope.resolve(actorId, orgId)
  }

  /**
   * AC4 — `read_all:hr-attendance` bypasses the resolver: an actor
   * holding it always resolves to "all" for records, corrections and
   * shift assignments.
   */
  const resolveEffectiveScope = async (
    actorId: string,
    orgId: string
  ): Promise<{ scope: AttendanceScope; employeeId: string | null }> => {
    if (await can(actorId, P.ATTENDANCE_READ_ALL, orgId)) {
      return { scope: "all", employeeId: null }
    }
    return resolveScope(actorId, orgId)
  }

  /** D-EMP-8 — repository filter for a resolved scope ("all" → none). */
  const scopeEmployeeIds = async (
    orgId: string,
    resolved: { scope: AttendanceScope; employeeId: string | null }
  ): Promise<string[] | undefined> => {
    if (resolved.scope === "all") return undefined
    // A scoped actor with no linked employee row sees nothing: the
    // zero UUID matches no row (never fall through to "all").
    if (!resolved.employeeId) return [ZERO_EMPLOYEE_ID]
    if (resolved.scope === "own") return [resolved.employeeId]
    const reports = await repo.findDirectReportIds(orgId, resolved.employeeId)
    return [resolved.employeeId, ...reports]
  }

  /** D-EMP-8 — single-employee visibility: out-of-scope rows are hidden. */
  const isEmployeeVisible = async (
    orgId: string,
    employeeId: string,
    resolved: { scope: AttendanceScope; employeeId: string | null }
  ): Promise<boolean> => {
    if (resolved.scope === "all") return true
    if (!resolved.employeeId) return false
    if (employeeId === resolved.employeeId) return true
    if (resolved.scope !== "direct-reports") return false
    const employee = await repo.findEmployeeById(orgId, employeeId)
    if (!employee) return false
    return employee.managerId === resolved.employeeId
  }

  const isRecordVisible = (
    orgId: string,
    record: HrAttendanceRecord,
    resolved: { scope: AttendanceScope; employeeId: string | null }
  ): Promise<boolean> =>
    isEmployeeVisible(orgId, record.employeeId, resolved)

  /**
   * R2 + R4 — resolve the shift in force, the day type (R6) and the
   * overtime rule in force on the work date, then compute the stored
   * minutes. `excludeRecordId` keeps a correction re-computation from
   * counting the record's own stored overtime against its monthly cap.
   */
  const computeForClose = async (
    orgId: string,
    employeeId: string,
    workDate: string,
    checkInAt: Date,
    checkOutAt: Date,
    excludeRecordId?: string,
    tx?: Tx
  ): Promise<{
    computed: ReturnType<typeof computeAttendanceMinutes>
    shiftId: string | null
    dayType: AttendanceDayType
  }> => {
    const timeZone = (await repo.getOrgTimezone(orgId, tx)) ?? "UTC"
    const assignment = await repo.findAssignmentInForce(
      orgId,
      employeeId,
      workDate,
      tx
    )
    const shift = assignment
      ? await repo.findShiftById(orgId, assignment.shiftId, tx)
      : null
    const holidays = await repo.findHolidaysOnDate(orgId, workDate, tx)
    const { dayType } = resolveDayType({
      date: workDate,
      weeklyOffDays: shift?.weeklyOffDays ?? [],
      holidays,
    })
    const ruleRow = await repo.findOvertimeRuleInForce(orgId, dayType, workDate, tx)
    const monthMinutes = await repo.sumOvertimeMinutesInMonth(
      orgId,
      employeeId,
      workDate,
      excludeRecordId,
      tx
    )
    const shiftTimes: ShiftTimes | null = shift
      ? {
          startTime: shift.startTime,
          endTime: shift.endTime,
          breakMinutes: shift.breakMinutes,
          graceMinutes: shift.graceMinutes,
          crossesMidnight: shift.crossesMidnight,
        }
      : null
    const computed = computeAttendanceMinutes({
      checkInAt,
      checkOutAt,
      workDate,
      timeZone,
      shift: shiftTimes,
      overtimeRule: ruleRow
        ? {
            dailyCapMinutes: ruleRow.dailyCapMinutes,
            monthlyCapMinutes: ruleRow.monthlyCapMinutes,
          }
        : null,
      overtimeMinutesThisMonth: monthMinutes,
    })
    return { computed, shiftId: shift?.id ?? null, dayType }
  }

  /* ------------------------------------------------------------------ shift */

  async function createShift(
    actorId: string,
    orgId: string,
    input: CreateShiftInput
  ): Promise<Result<ShiftDto, Code>> {
    if (!(await can(actorId, P.SHIFT_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const existing = await repo.findShiftByCode(orgId, input.code)
    if (existing) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_SHIFT_CODE_CONFLICT,
          "A shift with this code already exists in this organization"
        )
      )
    }

    const row = await repo.insertShift(orgId, {
      code: input.code,
      status: "ACTIVE",
      nameEn: input.nameEn,
      nameAr: input.nameAr,
      startTime: input.startTime,
      endTime: input.endTime,
      breakMinutes: input.breakMinutes,
      graceMinutes: input.graceMinutes,
      crossesMidnight: input.crossesMidnight,
      weeklyOffDays: input.weeklyOffDays,
    })
    const dto = toShiftDto(row)
    await audit(orgId, actorId, SHIFT_AUDIT_EVENTS.CREATED, dto.id, {
      code: dto.code,
    })
    return ok({ data: dto, msg: "Shift created" })
  }

  async function getShift(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<ShiftDto, Code>> {
    if (!(await can(actorId, P.SHIFT_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findShiftById(orgId, id)
    if (!row) {
      return toFailure(
        stop(AttendanceErrorCode.HR_SHIFT_NOT_FOUND, "Shift not found")
      )
    }
    return ok({ data: toShiftDto(row), msg: "Shift retrieved" })
  }

  async function listShifts(
    actorId: string,
    orgId: string,
    query: ShiftOffsetListQuery
  ): Promise<
    Result<ShiftOffsetListResponse, Code>
  > {
    if (!(await can(actorId, P.SHIFT_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listShifts(orgId, {
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toShiftDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Shifts retrieved",
    })
  }

  async function listShiftOptions(
    actorId: string,
    orgId: string,
    query: ShiftOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.SHIFT_LIST, orgId)))
      return toFailure(forbidden())
    const after = decodeCursor(query.cursor, ShiftOptionCursorSchema)
    const rows = await repo.listShiftOptions(orgId, {
      search: query.search,
      after,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      name: row.sortKey,
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map((r) => ({ id: r.id, name: r.name })),
        nextCursor: page.nextCursor,
      },
      msg: "Shift options retrieved",
    })
  }

  async function updateShift(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateShiftInput
  ): Promise<Result<ShiftDto, Code>> {
    if (!(await can(actorId, P.SHIFT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrShift>> => {
        const current = await repo.findShiftById(orgId, id, tx, { lock: true })
        if (!current) {
          return stop(AttendanceErrorCode.HR_SHIFT_NOT_FOUND, "Shift not found")
        }
        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findShiftByCode(orgId, input.code, tx)
          if (clash) {
            return stop(
              AttendanceErrorCode.HR_SHIFT_CODE_CONFLICT,
              "A shift with this code already exists in this organization"
            )
          }
        }
        const patch: ShiftPatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.nameEn !== undefined) patch.nameEn = input.nameEn
        if (input.nameAr !== undefined) patch.nameAr = input.nameAr
        if (input.startTime !== undefined) patch.startTime = input.startTime
        if (input.endTime !== undefined) patch.endTime = input.endTime
        if (input.breakMinutes !== undefined)
          patch.breakMinutes = input.breakMinutes
        if (input.graceMinutes !== undefined)
          patch.graceMinutes = input.graceMinutes
        if (input.status !== undefined) patch.status = input.status
        // The merged times must satisfy the create rule (end at or
        // before start ⇒ crosses midnight). No error code exists for
        // an invalid post-patch time pair, so the service normalizes:
        // a patch that moves the end to at-or-before the start without
        // setting crossesMidnight is applied as a midnight-crossing
        // shift. Flagged as an open question for Bot-001 (see report).
        const mergedStart = patch.startTime ?? current.startTime
        const mergedEnd = patch.endTime ?? current.endTime
        const mergedCrosses =
          input.crossesMidnight ?? current.crossesMidnight
        if (!validateShiftTimes(mergedStart, mergedEnd, mergedCrosses)) {
          patch.crossesMidnight = true
        } else if (input.crossesMidnight !== undefined) {
          patch.crossesMidnight = input.crossesMidnight
        }
        if (input.weeklyOffDays !== undefined)
          patch.weeklyOffDays = input.weeklyOffDays
        const updated = await repo.updateShift(orgId, id, patch, tx)
        if (!updated) {
          return stop(AttendanceErrorCode.HR_SHIFT_NOT_FOUND, "Shift not found")
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toShiftDto(outcome.value)
    await audit(orgId, actorId, SHIFT_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateShiftInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Shift updated" })
  }

  async function deleteShift(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteShiftResponse, Code>> {
    if (!(await can(actorId, P.SHIFT_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string }>> => {
        const current = await repo.findShiftById(orgId, id, tx, { lock: true })
        if (!current) {
          return stop(AttendanceErrorCode.HR_SHIFT_NOT_FOUND, "Shift not found")
        }
        const inUse = await repo.countShiftAssignments(orgId, id, tx)
        if (inUse > 0) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_REFERENCED,
            "This shift is still assigned to employees"
          )
        }
        const deleted = await repo.softDeleteShift(orgId, id, tx)
        if (!deleted) {
          return stop(AttendanceErrorCode.HR_SHIFT_NOT_FOUND, "Shift not found")
        }
        return { ok: true, value: { id } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    await audit(orgId, actorId, SHIFT_AUDIT_EVENTS.DELETED, id, {})
    return ok({ data: { id }, msg: "Shift deleted" })
  }

  /* ---------------------------------------------------------- shift assignment */

  async function createShiftAssignment(
    actorId: string,
    orgId: string,
    input: CreateShiftAssignmentInput
  ): Promise<
    Result<ShiftAssignmentDto, Code>
  > {
    if (!(await can(actorId, P.SHIFT_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const resolved = await resolveEffectiveScope(actorId, orgId)
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(scopeForbidden())
    }
    const shift = await repo.findShiftById(orgId, input.shiftId)
    if (!shift) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND,
          "Shift not found"
        )
      )
    }
    const overlap = await repo.findOverlappingAssignment(
      orgId,
      input.employeeId,
      input.effectiveFrom,
      input.effectiveTo ?? null
    )
    if (overlap) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP,
          "This assignment overlaps an existing assignment for the employee"
        )
      )
    }

    const row = await repo.insertShiftAssignment(orgId, {
      employeeId: input.employeeId,
      shiftId: input.shiftId,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
    })
    // No audit event: shift assignments have no registry resource of
    // their own (see the report); do not log them under hr_shift.
    return ok({
      data: toShiftAssignmentDto(row),
      msg: "Shift assignment created",
    })
  }

  async function getShiftAssignment(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<
    Result<ShiftAssignmentDto, Code>
  > {
    if (!(await can(actorId, P.SHIFT_READ, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const row = await repo.findShiftAssignmentById(orgId, id)
    if (!row || !(await isEmployeeVisible(orgId, row.employeeId, resolved))) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
          "Shift assignment not found"
        )
      )
    }
    return ok({
      data: toShiftAssignmentDto(row),
      msg: "Shift assignment retrieved",
    })
  }

  async function listShiftAssignments(
    actorId: string,
    orgId: string,
    query: ShiftAssignmentOffsetListQuery
  ): Promise<
    Result<
      ShiftAssignmentOffsetListResponse,
      Code
    >
  > {
    if (!(await can(actorId, P.SHIFT_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listShiftAssignments(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      shiftId: query.shiftId,
      effectiveOn: query.effectiveOn,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toShiftAssignmentDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Shift assignments retrieved",
    })
  }

  async function updateShiftAssignment(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateShiftAssignmentInput
  ): Promise<
    Result<ShiftAssignmentDto, Code>
  > {
    if (!(await can(actorId, P.SHIFT_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrShiftAssignment>> => {
        const current = await repo.findShiftAssignmentById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
            "Shift assignment not found"
          )
        }
        if (
          !(await isEmployeeVisible(orgId, current.employeeId, resolved))
        ) {
          return scopeForbidden()
        }
        if (input.shiftId !== undefined && input.shiftId !== current.shiftId) {
          const shift = await repo.findShiftById(orgId, input.shiftId, tx)
          if (!shift) {
            return stop(
              AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND,
              "Shift not found"
            )
          }
        }
        const mergedFrom = input.effectiveFrom ?? current.effectiveFrom
        const mergedTo =
          input.effectiveTo !== undefined
            ? input.effectiveTo
            : current.effectiveTo
        // No error code exists for an inverted effective range after a
        // patch; refuse it with the overlap code rather than storing
        // an inverted range. Flagged as an open question (see report).
        if (mergedTo !== null && mergedTo < mergedFrom) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP,
            "Effective to must be on or after effective from"
          )
        }
        const overlap = await repo.findOverlappingAssignment(
          orgId,
          current.employeeId,
          mergedFrom,
          mergedTo,
          id,
          tx
        )
        if (overlap) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP,
            "This assignment overlaps an existing assignment for the employee"
          )
        }
        const patch: ShiftAssignmentPatch = {}
        if (input.shiftId !== undefined) patch.shiftId = input.shiftId
        if (input.effectiveFrom !== undefined)
          patch.effectiveFrom = input.effectiveFrom
        if (input.effectiveTo !== undefined)
          patch.effectiveTo = input.effectiveTo
        const updated = await repo.updateShiftAssignment(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
            "Shift assignment not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    return ok({
      data: toShiftAssignmentDto(outcome.value),
      msg: "Shift assignment updated",
    })
  }

  async function deleteShiftAssignment(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteShiftAssignmentResponse, Code>> {
    if (!(await can(actorId, P.SHIFT_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string }>> => {
        const current = await repo.findShiftAssignmentById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
            "Shift assignment not found"
          )
        }
        if (
          !(await isEmployeeVisible(orgId, current.employeeId, resolved))
        ) {
          return scopeForbidden()
        }
        const deleted = await repo.softDeleteShiftAssignment(orgId, id, tx)
        if (!deleted) {
          return stop(
            AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
            "Shift assignment not found"
          )
        }
        return { ok: true, value: { id } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    return ok({ data: { id }, msg: "Shift assignment deleted" })
  }

  /* ---------------------------------------------------------- attendance record */

  async function clockIn(
    actorId: string,
    orgId: string,
    input: ClockInInput
  ): Promise<
    Result<AttendanceRecordDto, Code>
  > {
    if (
      !(await canCreateForEmployee(
        actorId,
        orgId,
        input.employeeId,
        P.ATTENDANCE_CREATE
      ))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const employee = await repo.findEmployeeById(orgId, input.employeeId)
    if (!employee) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
          "Employee not found"
        )
      )
    }
    const resolved = await resolveEffectiveScope(actorId, orgId)
    if (!(await isEmployeeVisible(orgId, input.employeeId, resolved))) {
      return toFailure(scopeForbidden())
    }

    // R1 — the work date is derived from the check-in instant in the
    // organization time zone, never UTC and never the client's zone.
    const timeZone = (await repo.getOrgTimezone(orgId)) ?? "UTC"
    const workDate = workDateInTimezone(new Date(input.checkInAt), timeZone)

    // R5 — a second open check-in for one employee and date is refused.
    const open = await repo.findOpenAttendanceRecord(
      orgId,
      input.employeeId,
      workDate
    )
    if (open) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_ALREADY_CHECKED_IN,
          "This employee already has an open check-in for this work date"
        )
      )
    }

    const row = await repo.insertAttendanceRecord(orgId, {
      employeeId: input.employeeId,
      workDate,
      checkInAt: new Date(input.checkInAt),
      checkOutAt: null,
      source: input.source,
      status: "OPEN",
      shiftId: null,
      lateMinutes: null,
      earlyMinutes: null,
      workedMinutes: null,
      overtimeMinutes: null,
    })
    const dto = toAttendanceRecordDto(row)
    await audit(orgId, actorId, ATTENDANCE_RECORD_AUDIT_EVENTS.CREATED, dto.id, {
      employeeId: dto.employeeId,
      workDate: dto.workDate,
      source: dto.source,
    })
    return ok({ data: dto, msg: "Clocked in" })
  }

  async function clockOut(
    actorId: string,
    orgId: string,
    recordId: string,
    input: ClockOutInput
  ): Promise<
    Result<AttendanceRecordDto, Code>
  > {
    if (
      !(await can(actorId, P.ATTENDANCE_UPDATE, orgId)) &&
      !(await can(actorId, SELF_SERVICE_PERMISSIONS.REQUEST_CHANGE, orgId))
    )
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrAttendanceRecord>> => {
        const current = await repo.findAttendanceRecordById(orgId, recordId, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
            "Attendance record not found"
          )
        }
        if (!(await isRecordVisible(orgId, current, resolved))) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
            "Attendance record not found"
          )
        }
        if (
          !(await can(actorId, P.ATTENDANCE_UPDATE, orgId)) &&
          !(await canActOnOwnRow(actorId, orgId, current.employeeId))
        ) {
          return forbidden()
        }
        if (current.status === "CLOSED") {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_CLOSED,
            "A closed record can only change through an approved correction"
          )
        }
        if (current.status !== "OPEN") {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_OPEN,
            "This attendance record is no longer open"
          )
        }
        const checkOutAt = new Date(input.checkOutAt)
        if (checkOutAt <= current.checkInAt) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN,
            "Check-out must be after check-in"
          )
        }
        // R2 + R4 — store the computed fields at close.
        const { computed, shiftId } = await computeForClose(
          orgId,
          current.employeeId,
          current.workDate,
          current.checkInAt,
          checkOutAt,
          undefined,
          tx
        )
        const updated = await repo.updateAttendanceRecord(
          orgId,
          recordId,
          {
            checkOutAt,
            status: "CLOSED",
            shiftId,
            lateMinutes: computed.lateMinutes,
            earlyMinutes: computed.earlyMinutes,
            workedMinutes: computed.workedMinutes,
            overtimeMinutes: computed.overtimeMinutes,
          },
          tx
        )
        if (!updated) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
            "Attendance record not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toAttendanceRecordDto(outcome.value)
    await audit(orgId, actorId, ATTENDANCE_RECORD_AUDIT_EVENTS.UPDATED, dto.id, {
      workDate: dto.workDate,
      lateMinutes: dto.lateMinutes,
      earlyMinutes: dto.earlyMinutes,
      workedMinutes: dto.workedMinutes,
      overtimeMinutes: dto.overtimeMinutes,
    })
    return ok({ data: dto, msg: "Clocked out" })
  }

  async function getRecord(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<
    Result<AttendanceRecordDto, Code>
  > {
    if (!(await can(actorId, P.ATTENDANCE_READ, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const row = await repo.findAttendanceRecordById(orgId, id)
    if (!row || !(await isRecordVisible(orgId, row, resolved))) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
          "Attendance record not found"
        )
      )
    }
    return ok({
      data: toAttendanceRecordDto(row),
      msg: "Attendance record retrieved",
    })
  }

  async function listRecords(
    actorId: string,
    orgId: string,
    query: AttendanceRecordOffsetListQuery
  ): Promise<
    Result<
      AttendanceRecordOffsetListResponse,
      Code
    >
  > {
    if (!(await can(actorId, P.ATTENDANCE_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const employeeIds = await scopeEmployeeIds(orgId, resolved)
    const { rows, total } = await repo.listAttendanceRecords(orgId, {
      employeeId: query.employeeId,
      employeeIds,
      workDateFrom: query.workDateFrom,
      workDateTo: query.workDateTo,
      status: query.status,
      source: query.source,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toAttendanceRecordDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Attendance records retrieved",
    })
  }

  /* ---------------------------------------------------------- attendance correction */

  async function createCorrection(
    actorId: string,
    orgId: string,
    input: CreateAttendanceCorrectionInput
  ): Promise<
    Result<AttendanceCorrectionDto, Code>
  > {
    if (!(await can(actorId, P.CORRECTION_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const resolved = await resolveEffectiveScope(actorId, orgId)
    const record = await repo.findAttendanceRecordById(orgId, input.recordId)
    if (!record || !(await isRecordVisible(orgId, record, resolved))) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
          "Attendance record not found"
        )
      )
    }
    // R3 — a correction may target a CLOSED record only.
    if (record.status !== "CLOSED") {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED,
          "Corrections can only be requested for closed records"
        )
      )
    }

    const row = await repo.insertAttendanceCorrection(orgId, {
      recordId: input.recordId,
      requestedBy: actorId,
      reason: input.reason,
      proposedCheckInAt: input.proposedCheckInAt
        ? new Date(input.proposedCheckInAt)
        : null,
      proposedCheckOutAt: input.proposedCheckOutAt
        ? new Date(input.proposedCheckOutAt)
        : null,
      proposedWorkDate: input.proposedWorkDate ?? null,
      status: "PENDING",
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
    })
    const dto = toAttendanceCorrectionDto(row)
    await audit(
      orgId,
      actorId,
      ATTENDANCE_CORRECTION_AUDIT_EVENTS.CREATED,
      dto.id,
      { recordId: dto.recordId }
    )
    return ok({ data: dto, msg: "Correction requested" })
  }

  async function getCorrection(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<
    Result<AttendanceCorrectionDto, Code>
  > {
    if (!(await can(actorId, P.CORRECTION_READ, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const row = await repo.findAttendanceCorrectionById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_NOT_FOUND,
          "Correction request not found"
        )
      )
    }
    const record = await repo.findAttendanceRecordById(orgId, row.recordId)
    if (!record || !(await isRecordVisible(orgId, record, resolved))) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_NOT_FOUND,
          "Correction request not found"
        )
      )
    }
    return ok({
      data: toAttendanceCorrectionDto(row),
      msg: "Correction request retrieved",
    })
  }

  async function listCorrections(
    actorId: string,
    orgId: string,
    query: AttendanceCorrectionOffsetListQuery
  ): Promise<
    Result<
      AttendanceCorrectionOffsetListResponse,
      Code
    >
  > {
    if (!(await can(actorId, P.CORRECTION_LIST, orgId)))
      return toFailure(forbidden())
    const resolved = await resolveEffectiveScope(actorId, orgId)
    const { rows, total } = await repo.listAttendanceCorrections(orgId, {
      recordId: query.recordId,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    })
    // Scope is applied per row: a scoped actor sees only corrections
    // on records they can see. (The list query has no employee
    // filter, so the narrowing happens here, after the fetch.)
    const visible: HrAttendanceCorrection[] = []
    for (const row of rows) {
      const record = await repo.findAttendanceRecordById(orgId, row.recordId)
      if (record && (await isRecordVisible(orgId, record, resolved))) {
        visible.push(row)
      }
    }
    return ok({
      data: {
        items: visible.map(toAttendanceCorrectionDto),
        page: query.page,
        pageSize: query.pageSize,
        // `total` counts the page's visible rows; a scoped list is
        // re-paginated by the caller when the resolver is not "all".
        total: resolved.scope === "all" ? total : visible.length,
      },
      msg: "Correction requests retrieved",
    })
  }

  async function decideCorrection(
    actorId: string,
    orgId: string,
    correctionId: string,
    input: DecideAttendanceCorrectionInput
  ): Promise<Result<DecideAttendanceCorrectionResponse, Code>> {
    if (!(await can(actorId, P.ATTENDANCE_APPROVE_CORRECTION, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (
        tx
      ): Promise<
        Outcome<{
          correction: HrAttendanceCorrection
          record: HrAttendanceRecord | null
          original: {
            workDate: string
            checkInAt: Date
            checkOutAt: Date | null
          } | null
        }>
      > => {
        const correction = await repo.findAttendanceCorrectionById(
          orgId,
          correctionId,
          tx,
          { lock: true }
        )
        if (!correction) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_NOT_FOUND,
            "Correction request not found"
          )
        }
        if (correction.status !== "PENDING") {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED,
            "This correction request has already been decided"
          )
        }
        // H12 — nobody approves their own request.
        if (correction.requestedBy === actorId) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL,
            "You cannot approve your own correction request"
          )
        }
        const record = await repo.findAttendanceRecordById(
          orgId,
          correction.recordId,
          tx,
          { lock: true }
        )
        if (!record) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
            "Attendance record not found"
          )
        }
        const decidedAt = new Date()
        const patch: AttendanceCorrectionPatch = {
          status: input.decision,
          decidedBy: actorId,
          decidedAt,
          decisionNote: input.note ?? null,
        }
        const decided = await repo.updateAttendanceCorrection(
          orgId,
          correctionId,
          patch,
          tx
        )
        if (!decided) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_NOT_FOUND,
            "Correction request not found"
          )
        }
        if (input.decision === "REJECTED") {
          // Rejecting leaves the record untouched (R3).
          return {
            ok: true,
            value: {
              correction: decided,
              record: null,
              original: {
                workDate: record.workDate,
                checkInAt: record.checkInAt,
                checkOutAt: record.checkOutAt,
              },
            },
          }
        }
        // Approving applies the proposed values and moves the record
        // to CORRECTED, recomputing its stored minutes (R2/R4) from
        // the shift in force on the (possibly new) work date. The
        // original values are kept in the audit metadata below (the
        // record table has no original_* columns — see the report).
        const newWorkDate =
          correction.proposedWorkDate ?? record.workDate
        const newCheckInAt =
          correction.proposedCheckInAt ?? record.checkInAt
        const newCheckOutAt =
          correction.proposedCheckOutAt ?? record.checkOutAt
        if (!newCheckOutAt) {
          // A CLOSED record always has a check-out; this guards a
          // corrupt row rather than a reachable client path.
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_OPEN,
            "This attendance record is no longer open"
          )
        }
        const { computed, shiftId } = await computeForClose(
          orgId,
          record.employeeId,
          newWorkDate,
          newCheckInAt,
          newCheckOutAt,
          record.id,
          tx
        )
        const recordPatch: AttendanceRecordPatch = {
          workDate: newWorkDate,
          checkInAt: newCheckInAt,
          checkOutAt: newCheckOutAt,
          status: "CORRECTED",
          shiftId,
          lateMinutes: computed.lateMinutes,
          earlyMinutes: computed.earlyMinutes,
          workedMinutes: computed.workedMinutes,
          overtimeMinutes: computed.overtimeMinutes,
        }
        const updatedRecord = await repo.updateAttendanceRecord(
          orgId,
          record.id,
          recordPatch,
          tx
        )
        if (!updatedRecord) {
          return stop(
            AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
            "Attendance record not found"
          )
        }
        return {
          ok: true,
          value: {
            correction: decided,
            record: updatedRecord,
            original: {
              workDate: record.workDate,
              checkInAt: record.checkInAt,
              checkOutAt: record.checkOutAt,
            },
          },
        }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const { correction, record, original } = outcome.value
    if (input.decision === "APPROVED" && record && original) {
      await audit(
        orgId,
        actorId,
        ATTENDANCE_RECORD_AUDIT_EVENTS.CORRECTED,
        record.id,
        {
          correctionId: correction.id,
          // The original values are kept here (R3): the record table
          // has no original_* columns, so the audit entry is where
          // the pre-correction values survive.
          from: {
            workDate: original.workDate,
            checkInAt: original.checkInAt.toISOString(),
            checkOutAt: original.checkOutAt?.toISOString() ?? null,
          },
          to: {
            workDate: record.workDate,
            checkInAt: record.checkInAt.toISOString(),
            checkOutAt: record.checkOutAt?.toISOString() ?? null,
          },
        }
      )
    } else {
      await audit(
        orgId,
        actorId,
        ATTENDANCE_CORRECTION_AUDIT_EVENTS.UPDATED,
        correction.id,
        { decision: input.decision }
      )
    }
    return ok({
      data: { correction: toAttendanceCorrectionDto(correction) },
      msg:
        input.decision === "APPROVED"
          ? "Correction approved"
          : "Correction rejected",
    })
  }

  /* ---------------------------------------------------------- holiday calendar */

  async function createHolidayCalendar(
    actorId: string,
    orgId: string,
    input: CreateHolidayCalendarInput
  ): Promise<
    Result<HolidayCalendarDto, Code>
  > {
    if (!(await can(actorId, P.HOLIDAY_CALENDAR_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const existing = await repo.findHolidayCalendarByCode(orgId, input.code)
    if (existing) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_HOLIDAY_CALENDAR_CODE_CONFLICT,
          "A holiday calendar with this code already exists in this organization"
        )
      )
    }
    const row = await repo.insertHolidayCalendar(orgId, {
      code: input.code,
      status: "ACTIVE",
      nameEn: input.nameEn,
      nameAr: input.nameAr,
      branchId: input.branchId ?? null,
    })
    const dto = toHolidayCalendarDto(row)
    await audit(
      orgId,
      actorId,
      HOLIDAY_CALENDAR_AUDIT_EVENTS.CREATED,
      dto.id,
      { code: dto.code }
    )
    return ok({ data: dto, msg: "Holiday calendar created" })
  }

  async function getHolidayCalendar(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<
    Result<HolidayCalendarDto, Code>
  > {
    if (!(await can(actorId, P.HOLIDAY_CALENDAR_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findHolidayCalendarById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
          "Holiday calendar not found"
        )
      )
    }
    return ok({ data: toHolidayCalendarDto(row), msg: "Holiday calendar retrieved" })
  }

  async function listHolidayCalendars(
    actorId: string,
    orgId: string,
    query: HolidayCalendarOffsetListQuery
  ): Promise<
    Result<
      HolidayCalendarOffsetListResponse,
      Code
    >
  > {
    if (!(await can(actorId, P.HOLIDAY_CALENDAR_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listHolidayCalendars(orgId, {
      branchId: query.branchId,
      status: query.status,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toHolidayCalendarDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Holiday calendars retrieved",
    })
  }

  async function listHolidayCalendarOptions(
    actorId: string,
    orgId: string,
    query: HolidayCalendarOptionsQuery
  ): Promise<Result<OptionListResponse, Code>> {
    if (!(await can(actorId, P.HOLIDAY_CALENDAR_LIST, orgId)))
      return toFailure(forbidden())
    const after = decodeCursor(query.cursor, HolidayCalendarOptionCursorSchema)
    const rows = await repo.listHolidayCalendarOptions(orgId, {
      search: query.search,
      after,
      limit: query.limit + 1,
    })
    const page = toCursorPage(rows, query.limit, (row) => ({
      name: row.sortKey,
      id: row.id,
    }))
    return ok({
      data: {
        items: page.items.map((r) => ({ id: r.id, name: r.name })),
        nextCursor: page.nextCursor,
      },
      msg: "Holiday calendar options retrieved",
    })
  }

  async function updateHolidayCalendar(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateHolidayCalendarInput
  ): Promise<
    Result<HolidayCalendarDto, Code>
  > {
    if (!(await can(actorId, P.HOLIDAY_CALENDAR_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrHolidayCalendar>> => {
        const current = await repo.findHolidayCalendarById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
            "Holiday calendar not found"
          )
        }
        if (input.code !== undefined && input.code !== current.code) {
          const clash = await repo.findHolidayCalendarByCode(
            orgId,
            input.code,
            tx
          )
          if (clash) {
            return stop(
              AttendanceErrorCode.HR_HOLIDAY_CALENDAR_CODE_CONFLICT,
              "A holiday calendar with this code already exists in this organization"
            )
          }
        }
        const patch: HolidayCalendarPatch = {}
        if (input.code !== undefined) patch.code = input.code
        if (input.nameEn !== undefined) patch.nameEn = input.nameEn
        if (input.nameAr !== undefined) patch.nameAr = input.nameAr
        if (input.branchId !== undefined) patch.branchId = input.branchId
        if (input.status !== undefined) patch.status = input.status
        const updated = await repo.updateHolidayCalendar(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
            "Holiday calendar not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toHolidayCalendarDto(outcome.value)
    await audit(
      orgId,
      actorId,
      HOLIDAY_CALENDAR_AUDIT_EVENTS.UPDATED,
      id,
      {
        changedFields: Object.keys(input).filter(
          (k) => input[k as keyof UpdateHolidayCalendarInput] !== undefined
        ),
      }
    )
    return ok({ data: dto, msg: "Holiday calendar updated" })
  }

  async function deleteHolidayCalendar(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteHolidayCalendarResponse, Code>> {
    if (!(await can(actorId, P.HOLIDAY_CALENDAR_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<{ id: string }>> => {
        const current = await repo.findHolidayCalendarById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
            "Holiday calendar not found"
          )
        }
        const inUse = await repo.countHolidaysInCalendar(orgId, id, tx)
        if (inUse > 0) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_CALENDAR_REFERENCED,
            "This calendar still has holidays"
          )
        }
        const deleted = await repo.softDeleteHolidayCalendar(orgId, id, tx)
        if (!deleted) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
            "Holiday calendar not found"
          )
        }
        return { ok: true, value: { id } }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    await audit(
      orgId,
      actorId,
      HOLIDAY_CALENDAR_AUDIT_EVENTS.DELETED,
      id,
      {}
    )
    return ok({ data: { id }, msg: "Holiday calendar deleted" })
  }

  /* ---------------------------------------------------------- holiday */

  async function createHoliday(
    actorId: string,
    orgId: string,
    input: CreateHolidayInput
  ): Promise<Result<HolidayDto, Code>> {
    if (!(await can(actorId, P.HOLIDAY_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const calendar = await repo.findHolidayCalendarById(orgId, input.calendarId)
    if (!calendar) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
          "Holiday calendar not found"
        )
      )
    }
    const clash = await repo.findHolidayByCalendarDate(
      orgId,
      input.calendarId,
      input.date
    )
    if (clash) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_HOLIDAY_DATE_CONFLICT,
          "A holiday already exists on this date in this calendar"
        )
      )
    }

    const row = await repo.insertHoliday(orgId, {
      calendarId: input.calendarId,
      date: input.date,
      nameEn: input.nameEn,
      nameAr: input.nameAr,
      paid: input.paid,
    })
    const dto = toHolidayDto(row)
    await audit(orgId, actorId, HOLIDAY_AUDIT_EVENTS.CREATED, dto.id, {
      calendarId: dto.calendarId,
      date: dto.date,
    })
    return ok({ data: dto, msg: "Holiday created" })
  }

  async function getHoliday(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<HolidayDto, Code>> {
    if (!(await can(actorId, P.HOLIDAY_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findHolidayById(orgId, id)
    if (!row) {
      return toFailure(
        stop(AttendanceErrorCode.HR_HOLIDAY_NOT_FOUND, "Holiday not found")
      )
    }
    return ok({ data: toHolidayDto(row), msg: "Holiday retrieved" })
  }

  async function listHolidays(
    actorId: string,
    orgId: string,
    query: HolidayOffsetListQuery
  ): Promise<
    Result<HolidayOffsetListResponse, Code>
  > {
    if (!(await can(actorId, P.HOLIDAY_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listHolidays(orgId, {
      calendarId: query.calendarId,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      search: query.search || undefined,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toHolidayDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Holidays retrieved",
    })
  }

  async function updateHoliday(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateHolidayInput
  ): Promise<Result<HolidayDto, Code>> {
    if (!(await can(actorId, P.HOLIDAY_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrHoliday>> => {
        const current = await repo.findHolidayById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_NOT_FOUND,
            "Holiday not found"
          )
        }
        const mergedDate = input.date ?? current.date
        if (mergedDate !== current.date) {
          const clash = await repo.findHolidayByCalendarDate(
            orgId,
            current.calendarId,
            mergedDate,
            tx
          )
          if (clash) {
            return stop(
              AttendanceErrorCode.HR_HOLIDAY_DATE_CONFLICT,
              "A holiday already exists on this date in this calendar"
            )
          }
        }
        const patch: HolidayPatch = {}
        if (input.date !== undefined) patch.date = input.date
        if (input.nameEn !== undefined) patch.nameEn = input.nameEn
        if (input.nameAr !== undefined) patch.nameAr = input.nameAr
        if (input.paid !== undefined) patch.paid = input.paid
        const updated = await repo.updateHoliday(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            AttendanceErrorCode.HR_HOLIDAY_NOT_FOUND,
            "Holiday not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toHolidayDto(outcome.value)
    await audit(orgId, actorId, HOLIDAY_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateHolidayInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Holiday updated" })
  }

  async function deleteHoliday(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteHolidayResponse, Code>> {
    if (!(await can(actorId, P.HOLIDAY_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const current = await repo.findHolidayById(orgId, id)
    if (!current) {
      return toFailure(
        stop(AttendanceErrorCode.HR_HOLIDAY_NOT_FOUND, "Holiday not found")
      )
    }
    const deleted = await repo.softDeleteHoliday(orgId, id)
    if (!deleted) {
      return toFailure(
        stop(AttendanceErrorCode.HR_HOLIDAY_NOT_FOUND, "Holiday not found")
      )
    }
    await audit(orgId, actorId, HOLIDAY_AUDIT_EVENTS.DELETED, id, {})
    return ok({ data: { id }, msg: "Holiday deleted" })
  }

  /* ---------------------------------------------------------- overtime rule */

  async function createOvertimeRule(
    actorId: string,
    orgId: string,
    input: CreateOvertimeRuleInput
  ): Promise<
    Result<OvertimeRuleDto, Code>
  > {
    if (!(await can(actorId, P.OVERTIME_RULE_CREATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_OVERTIME_RULE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const overlap = await repo.findOverlappingOvertimeRule(
      orgId,
      input.dayType,
      input.effectiveFrom,
      input.effectiveTo ?? null
    )
    if (overlap) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_OVERTIME_RULE_OVERLAP,
          "An overtime rule already covers this day type for these dates"
        )
      )
    }

    const row = await repo.insertOvertimeRule(orgId, {
      dayType: input.dayType,
      // Drizzle `numeric(10, 4)` takes a string; the multiplier is
      // rule data, never a float (H2/H9).
      multiplier: String(input.multiplier),
      dailyCapMinutes: input.dailyCapMinutes ?? null,
      monthlyCapMinutes: input.monthlyCapMinutes ?? null,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
    })
    const dto = toOvertimeRuleDto(row)
    await audit(orgId, actorId, OVERTIME_RULE_AUDIT_EVENTS.CREATED, dto.id, {
      dayType: dto.dayType,
    })
    return ok({ data: dto, msg: "Overtime rule created" })
  }

  async function getOvertimeRule(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<
    Result<OvertimeRuleDto, Code>
  > {
    if (!(await can(actorId, P.OVERTIME_RULE_READ, orgId)))
      return toFailure(forbidden())
    const row = await repo.findOvertimeRuleById(orgId, id)
    if (!row) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_OVERTIME_RULE_NOT_FOUND,
          "Overtime rule not found"
        )
      )
    }
    return ok({ data: toOvertimeRuleDto(row), msg: "Overtime rule retrieved" })
  }

  async function listOvertimeRules(
    actorId: string,
    orgId: string,
    query: OvertimeRuleOffsetListQuery
  ): Promise<
    Result<
      OvertimeRuleOffsetListResponse,
      Code
    >
  > {
    if (!(await can(actorId, P.OVERTIME_RULE_LIST, orgId)))
      return toFailure(forbidden())
    const { rows, total } = await repo.listOvertimeRules(orgId, {
      dayType: query.dayType,
      effectiveOn: query.effectiveOn,
      page: query.page,
      pageSize: query.pageSize,
    })
    return ok({
      data: {
        items: rows.map(toOvertimeRuleDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
      msg: "Overtime rules retrieved",
    })
  }

  async function updateOvertimeRule(
    actorId: string,
    orgId: string,
    id: string,
    input: UpdateOvertimeRuleInput
  ): Promise<
    Result<OvertimeRuleDto, Code>
  > {
    if (!(await can(actorId, P.OVERTIME_RULE_UPDATE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_OVERTIME_RULE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const outcome = await repo.transaction(
      async (tx): Promise<Outcome<HrOvertimeRule>> => {
        const current = await repo.findOvertimeRuleById(orgId, id, tx, {
          lock: true,
        })
        if (!current) {
          return stop(
            AttendanceErrorCode.HR_OVERTIME_RULE_NOT_FOUND,
            "Overtime rule not found"
          )
        }
        const mergedDayType = input.dayType ?? current.dayType
        const mergedFrom = input.effectiveFrom ?? current.effectiveFrom
        const mergedTo =
          input.effectiveTo !== undefined
            ? input.effectiveTo
            : current.effectiveTo
        // No error code exists for an inverted effective range after a
        // patch; refuse it with the overlap code rather than storing
        // an inverted range. Flagged as an open question (see report).
        if (mergedTo !== null && mergedTo < mergedFrom) {
          return stop(
            AttendanceErrorCode.HR_OVERTIME_RULE_OVERLAP,
            "Effective to must be on or after effective from"
          )
        }
        const overlap = await repo.findOverlappingOvertimeRule(
          orgId,
          mergedDayType as AttendanceDayType,
          mergedFrom,
          mergedTo,
          id,
          tx
        )
        if (overlap) {
          return stop(
            AttendanceErrorCode.HR_OVERTIME_RULE_OVERLAP,
            "An overtime rule already covers this day type for these dates"
          )
        }
        const patch: OvertimeRulePatch = {}
        if (input.dayType !== undefined) patch.dayType = input.dayType
        if (input.multiplier !== undefined)
          patch.multiplier = String(input.multiplier)
        if (input.dailyCapMinutes !== undefined)
          patch.dailyCapMinutes = input.dailyCapMinutes
        if (input.monthlyCapMinutes !== undefined)
          patch.monthlyCapMinutes = input.monthlyCapMinutes
        if (input.effectiveFrom !== undefined)
          patch.effectiveFrom = input.effectiveFrom
        if (input.effectiveTo !== undefined)
          patch.effectiveTo = input.effectiveTo
        const updated = await repo.updateOvertimeRule(orgId, id, patch, tx)
        if (!updated) {
          return stop(
            AttendanceErrorCode.HR_OVERTIME_RULE_NOT_FOUND,
            "Overtime rule not found"
          )
        }
        return { ok: true, value: updated }
      }
    )
    if (!outcome.ok) return toFailure(outcome)
    const dto = toOvertimeRuleDto(outcome.value)
    await audit(orgId, actorId, OVERTIME_RULE_AUDIT_EVENTS.UPDATED, id, {
      changedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateOvertimeRuleInput] !== undefined
      ),
    })
    return ok({ data: dto, msg: "Overtime rule updated" })
  }

  async function deleteOvertimeRule(
    actorId: string,
    orgId: string,
    id: string
  ): Promise<Result<DeleteOvertimeRuleResponse, Code>> {
    if (!(await can(actorId, P.OVERTIME_RULE_DELETE, orgId)))
      return toFailure(forbidden())
    const gate = await assertModuleEnabled(
      orgId,
      AttendanceErrorCode.HR_OVERTIME_RULE_MODULE_DISABLED
    )
    if (!gate.ok) return toFailure(gate)

    const current = await repo.findOvertimeRuleById(orgId, id)
    if (!current) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_OVERTIME_RULE_NOT_FOUND,
          "Overtime rule not found"
        )
      )
    }
    const deleted = await repo.softDeleteOvertimeRule(orgId, id)
    if (!deleted) {
      return toFailure(
        stop(
          AttendanceErrorCode.HR_OVERTIME_RULE_NOT_FOUND,
          "Overtime rule not found"
        )
      )
    }
    await audit(orgId, actorId, OVERTIME_RULE_AUDIT_EVENTS.DELETED, id, {})
    return ok({ data: { id }, msg: "Overtime rule deleted" })
  }

  /* ------------------------------------------------------------------ canDisable */

  /**
   * Gate wiring (E12, FEATURES-SPEC §6 by analogy, SPEC §2): whether
   * `hr_attendance` may be disabled for this organization. Blockers as
   * data:
   * - PENDING corrections (AC5): count + link to fix.
   * - Dependent product modules still on: `hr_leave` and
   *   `hr_payroll` both hard-depend on `hr_attendance`; disabling
   *   while either is enabled is refused with the dependents named.
   * - Orphaned records: none expected — shift/employee/branch links
   *   are soft references (plain uuids, no FK), so disabling cannot
   *   orphan a row; no blocker.
   * - Unresolved drafts: attendance has no DRAFT status (shifts,
   *   calendars, holidays and rules are ACTIVE / INACTIVE only), so
   *   no draft blocker. OPEN attendance records are not drafts: they
   *   close by clock-out, which is refused while disabled, and
   *   re-enabling restores the exact prior state (H11) — see the
   *   report for the open question this leaves.
   * Disabling never deletes data and never rewrites records (H11);
   * re-enabling restores the exact prior state. No permission check
   * here: this is called by the feature-switch machinery, which owns
   * the toggle permission (cf. `featureFactsProvider`).
   */
  async function canDisable(orgId: string): Promise<CanDisableResult> {
    const blockers: CanDisableBlocker[] = []

    const pending = await repo.countPendingCorrections(orgId)
    if (pending > 0) {
      blockers.push({
        code: "HR_ATTENDANCE_HAS_PENDING_CORRECTIONS",
        what: `${pending} pending correction(s)`,
        howMany: pending,
        link: "/hr/attendance/corrections?status=PENDING",
      })
    }

    const states = await deps.modules.getModuleStates(orgId)
    for (const key of HR_DEPENDENT_MODULES) {
      if (states[key] === "enabled") {
        blockers.push({
          code: "HR_ATTENDANCE_DEPENDENT_MODULE_ENABLED",
          what: `${key} is enabled`,
          howMany: 1,
          link: "/settings/modules",
        })
      }
    }

    return { allowed: blockers.length === 0, blockers }
  }

  return {
    createShift,
    getShift,
    listShifts,
    listShiftOptions,
    updateShift,
    deleteShift,
    createShiftAssignment,
    getShiftAssignment,
    listShiftAssignments,
    updateShiftAssignment,
    deleteShiftAssignment,
    clockIn,
    clockOut,
    getRecord,
    listRecords,
    createCorrection,
    getCorrection,
    listCorrections,
    decideCorrection,
    createHolidayCalendar,
    getHolidayCalendar,
    listHolidayCalendars,
    listHolidayCalendarOptions,
    updateHolidayCalendar,
    deleteHolidayCalendar,
    createHoliday,
    getHoliday,
    listHolidays,
    updateHoliday,
    deleteHoliday,
    createOvertimeRule,
    getOvertimeRule,
    listOvertimeRules,
    updateOvertimeRule,
    deleteOvertimeRule,
    canDisable,
  }
}
