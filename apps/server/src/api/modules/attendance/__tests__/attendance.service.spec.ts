import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { AttendanceErrorCode } from "@avuny/contracts/attendance"
import type {
  HrAttendanceRecord,
  HrEmployee,
  HrHolidayCalendar,
  HrOvertimeRule,
  HrShift,
  HrShiftAssignment,
} from "@avuny/db"
import { createAttendanceService } from "../attendance.service.js"
import {
  createFakeAttendanceRepository,
  makeAttendanceRecordRow,
  makeEmployeeRow,
  makeHolidayCalendarRow,
  makeOvertimeRuleRow,
  makeShiftAssignmentRow,
  makeShiftRow,
  FakeActivityLog,
  FakeModuleGate,
  FakePermissionChecker,
  FakeScopeResolver,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"

const dayShift = makeShiftRow()
const dayAssignment = makeShiftAssignmentRow()
const workdayRule = makeOvertimeRuleRow()

type Initial = {
  employees?: HrEmployee[]
  shifts?: HrShift[]
  assignments?: HrShiftAssignment[]
  records?: HrAttendanceRecord[]
  calendars?: HrHolidayCalendar[]
  rules?: HrOvertimeRule[]
}

function setup(initial: Initial = {}) {
  const repository = createFakeAttendanceRepository({
    employees: initial.employees ?? [
      makeEmployeeRow(),
      makeEmployeeRow({ id: "employee-2", managerId: "employee-1" }),
    ],
    shifts: initial.shifts ?? [dayShift],
    assignments: initial.assignments ?? [dayAssignment],
    records: initial.records ?? [],
    calendars: initial.calendars ?? [],
    rules: initial.rules ?? [workdayRule],
  })
  const permissions = new FakePermissionChecker()
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate()
  const scope = new FakeScopeResolver()
  const service = createAttendanceService({
    repository,
    permissions,
    activityLog,
    modules,
    scope,
  })
  return { service, repository, permissions, activityLog, modules, scope }
}

const createShiftInput = {
  code: "NIGHT",
  nameEn: "Night shift",
  nameAr: "وردية ليلية",
  startTime: "22:00",
  endTime: "06:00",
  breakMinutes: 30,
  graceMinutes: 10,
  crossesMidnight: true,
  weeklyOffDays: [5],
}

const createAssignmentInput = {
  employeeId: "employee-2",
  shiftId: "shift-1",
  effectiveFrom: "2026-02-01",
  effectiveTo: null,
}

const clockInInput = {
  employeeId: "employee-1",
  workDate: "2026-01-05",
  checkInAt: "2026-01-05T09:20:00Z",
  source: "WEB" as const,
}

const clockOutInput = { checkOutAt: "2026-01-05T18:00:00Z" }

/** Clock in employee-1 on 2026-01-05 and close the record. */
async function closedRecord(t: ReturnType<typeof setup>) {
  const inResult = await t.service.clockIn(ACTOR, ORG, clockInInput)
  expect(inResult.success).toBe(true)
  if (!inResult.success) throw new Error("clock-in failed in helper")
  const outResult = await t.service.clockOut(
    ACTOR,
    ORG,
    inResult.data.id,
    clockOutInput
  )
  expect(outResult.success).toBe(true)
  if (!outResult.success) throw new Error("clock-out failed in helper")
  return outResult.data
}

describe("attendance service", () => {
  /* ---------------------------------------------------------- authorization */

  const writeCalls = [
    [
      "createShift",
      (t: ReturnType<typeof setup>) =>
        t.service.createShift(ACTOR, ORG, createShiftInput),
    ],
    [
      "updateShift",
      (t: ReturnType<typeof setup>) =>
        t.service.updateShift(ACTOR, ORG, "shift-1", { nameEn: "New" }),
    ],
    [
      "deleteShift",
      (t: ReturnType<typeof setup>) =>
        t.service.deleteShift(ACTOR, ORG, "shift-1"),
    ],
    [
      "createShiftAssignment",
      (t: ReturnType<typeof setup>) =>
        t.service.createShiftAssignment(ACTOR, ORG, createAssignmentInput),
    ],
    [
      "clockIn",
      (t: ReturnType<typeof setup>) =>
        t.service.clockIn(ACTOR, ORG, clockInInput),
    ],
    [
      "clockOut",
      (t: ReturnType<typeof setup>) =>
        t.service.clockOut(ACTOR, ORG, "record-1", clockOutInput),
    ],
    [
      "createCorrection",
      (t: ReturnType<typeof setup>) =>
        t.service.createCorrection(ACTOR, ORG, {
          recordId: "record-1",
          reason: "Forgot to clock out",
        }),
    ],
    [
      "decideCorrection",
      (t: ReturnType<typeof setup>) =>
        t.service.decideCorrection(ACTOR, ORG, "correction-1", {
          decision: "APPROVED",
        }),
    ],
    [
      "createHolidayCalendar",
      (t: ReturnType<typeof setup>) =>
        t.service.createHolidayCalendar(ACTOR, ORG, {
          code: "MAIN",
          nameEn: "Main calendar",
          nameAr: "التقويم الرئيسي",
          branchId: null,
        }),
    ],
    [
      "createHoliday",
      (t: ReturnType<typeof setup>) =>
        t.service.createHoliday(ACTOR, ORG, {
          calendarId: "calendar-1",
          date: "2026-01-07",
          nameEn: "New Year",
          nameAr: "رأس السنة",
          paid: true,
        }),
    ],
    [
      "createOvertimeRule",
      (t: ReturnType<typeof setup>) =>
        t.service.createOvertimeRule(ACTOR, ORG, {
          dayType: "HOLIDAY",
          multiplier: 2,
          dailyCapMinutes: null,
          monthlyCapMinutes: null,
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        }),
    ],
  ] as const

  const readCalls = [
    [
      "getShift",
      (t: ReturnType<typeof setup>) => t.service.getShift(ACTOR, ORG, "shift-1"),
    ],
    [
      "listShifts",
      (t: ReturnType<typeof setup>) =>
        t.service.listShifts(ACTOR, ORG, { page: 1, pageSize: 20 }),
    ],
    [
      "getRecord",
      (t: ReturnType<typeof setup>) =>
        t.service.getRecord(ACTOR, ORG, "record-1"),
    ],
  ] as const

  it.each([...writeCalls, ...readCalls])(
    "denies %s without permission",
    async (_name, run) => {
      const t = setup()
      t.permissions.setAllow(false)

      const result = await run(t)

      expect(result).toMatchObject({
        success: false,
        error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      })
      expect(t.activityLog.entries).toHaveLength(0)
    }
  )

  it("checks the permission before the module gate (D-EMP-5 pattern)", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    t.modules.setState("hr_attendance", "disabled")

    const result = await t.service.createShift(ACTOR, ORG, createShiftInput)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  it("checks the right permission key with the org as resource", async () => {
    const t = setup()
    await t.service.createShift(ACTOR, ORG, createShiftInput)
    expect(t.permissions.checks[0]).toEqual({
      key: "create:hr-shift",
      orgId: ORG,
      resourceId: ORG,
    })
  })

  it("still allows reads while hr_attendance is disabled, writes refuse", async () => {
    const t = setup()
    t.modules.setState("hr_attendance", "disabled")

    const got = await t.service.getShift(ACTOR, ORG, "shift-1")
    expect(got.success).toBe(true)
    const listed = await t.service.listShifts(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)

    const created = await t.service.createShift(ACTOR, ORG, createShiftInput)
    expect(created).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED,
    })
    const clockedIn = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(clockedIn).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED,
    })
  })

  /* ------------------------------------------------------------------ shift */

  it("creates a shift and logs hr_shift.created", async () => {
    const t = setup({ shifts: [] })

    const result = await t.service.createShift(ACTOR, ORG, createShiftInput)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      orgId: ORG,
      code: "NIGHT",
      status: "ACTIVE",
      startTime: "22:00",
      endTime: "06:00",
      crossesMidnight: true,
    })
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "hr_shift.created",
        resourceId: result.data.id,
        metadata: { code: "NIGHT" },
      }),
    ])
  })

  it("refuses a duplicate shift code (409)", async () => {
    const t = setup()

    const result = await t.service.createShift(ACTOR, ORG, {
      ...createShiftInput,
      code: "DAY",
    })

    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_CODE_CONFLICT,
    })
  })

  it("normalizes an update that moves the end to at-or-before the start (crosses midnight)", async () => {
    const t = setup()

    const result = await t.service.updateShift(ACTOR, ORG, "shift-1", {
      endTime: "08:00",
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.crossesMidnight).toBe(true)
    expect(result.data.endTime).toBe("08:00")
  })

  it("refuses an update to a code another shift holds (409)", async () => {
    const t = setup({
      shifts: [dayShift, makeShiftRow({ id: "shift-2", code: "NIGHT" })],
    })

    const result = await t.service.updateShift(ACTOR, ORG, "shift-1", {
      code: "NIGHT",
    })

    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_CODE_CONFLICT,
    })
  })

  it("refuses to delete a shift still assigned to employees (409)", async () => {
    const t = setup()

    const result = await t.service.deleteShift(ACTOR, ORG, "shift-1")

    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_REFERENCED,
    })
  })

  it("deletes an unreferenced shift and logs hr_shift.deleted", async () => {
    const t = setup({ assignments: [] })

    const result = await t.service.deleteShift(ACTOR, ORG, "shift-1")

    expect(result).toMatchObject({ success: true, data: { id: "shift-1" } })
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({ action: "hr_shift.deleted" }),
    ])
  })

  it("answers 404 for a missing shift", async () => {
    const t = setup()
    const result = await t.service.getShift(ACTOR, ORG, "shift-gone")
    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_NOT_FOUND,
    })
  })

  /* ------------------------------------------------------- shift assignment */

  it("creates a shift assignment", async () => {
    const t = setup()

    const result = await t.service.createShiftAssignment(
      ACTOR,
      ORG,
      createAssignmentInput
    )

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      employeeId: "employee-2",
      shiftId: "shift-1",
      effectiveFrom: "2026-02-01",
    })
  })

  it("refuses an overlapping assignment for the same employee (409)", async () => {
    const t = setup()

    const result = await t.service.createShiftAssignment(ACTOR, ORG, {
      employeeId: "employee-1",
      shiftId: "shift-1",
      effectiveFrom: "2026-01-15",
      effectiveTo: null,
    })

    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP,
    })
  })

  it("answers 404 for an unknown assignment employee and shift", async () => {
    const t = setup()

    const noEmployee = await t.service.createShiftAssignment(ACTOR, ORG, {
      ...createAssignmentInput,
      employeeId: "employee-gone",
    })
    expect(noEmployee).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
    })

    const noShift = await t.service.createShiftAssignment(ACTOR, ORG, {
      ...createAssignmentInput,
      shiftId: "shift-gone",
    })
    expect(noShift).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND,
    })
  })

  /* ------------------------------------------------------- records: AC1, AC2, R5 */

  it("clocks in with the derived work date and an OPEN status (R1)", async () => {
    const t = setup()

    const result = await t.service.clockIn(ACTOR, ORG, clockInInput)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      employeeId: "employee-1",
      workDate: "2026-01-05",
      status: "OPEN",
      checkInAt: "2026-01-05T09:20:00.000Z",
      checkOutAt: null,
      lateMinutes: null,
    })
    expect(t.activityLog.entries).toEqual([
      expect.objectContaining({
        action: "hr_attendance.created",
        metadata: {
          employeeId: "employee-1",
          workDate: "2026-01-05",
          source: "WEB",
        },
      }),
    ])
  })

  it("AC2: a 23:30 UTC check-in lands on the next business day in Africa/Cairo", async () => {
    const t = setup()
    t.repository.timezone = "Africa/Cairo"

    const result = await t.service.clockIn(ACTOR, ORG, {
      employeeId: "employee-1",
      workDate: "2026-01-05",
      checkInAt: "2026-01-05T23:30:00Z",
      source: "WEB",
    })

    expect(result.success).toBe(true)
    if (!result.success) return
    // 23:30 UTC is 01:30 the next day in Cairo — the derived work
    // date is 2026-01-06, never the client-supplied 2026-01-05.
    expect(result.data.workDate).toBe("2026-01-06")
  })

  it("R5: refuses a second open check-in for one employee and date (409)", async () => {
    const t = setup()
    const first = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(first.success).toBe(true)

    const second = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      checkInAt: "2026-01-05T10:00:00Z",
    })

    expect(second).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_ALREADY_CHECKED_IN,
    })
  })

  it("answers 404 when clocking in an unknown employee", async () => {
    const t = setup()
    const result = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      employeeId: "employee-gone",
    })
    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
    })
  })

  it("AC1: clock-out stores late / worked / overtime from the shift in force (R2, R4)", async () => {
    const t = setup()
    const inResult = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(inResult.success).toBe(true)
    if (!inResult.success) return

    const result = await t.service.clockOut(
      ACTOR,
      ORG,
      inResult.data.id,
      clockOutInput
    )

    expect(result.success).toBe(true)
    if (!result.success) return
    // Shift 09:00–17:00, grace 15, break 60. In 09:20 → late 5.
    // Out 18:00 → worked 520 − 60 = 460, overtime 60 (cap 120).
    expect(result.data).toMatchObject({
      status: "CLOSED",
      shiftId: "shift-1",
      lateMinutes: 5,
      earlyMinutes: 0,
      workedMinutes: 460,
      overtimeMinutes: 60,
    })
    expect(t.activityLog.entries).toContainEqual(
      expect.objectContaining({
        action: "hr_attendance.updated",
        metadata: expect.objectContaining({ overtimeMinutes: 60 }),
      })
    )
  })

  it("caps overtime at the rule's daily cap (R4)", async () => {
    const t = setup({
      rules: [
        makeOvertimeRuleRow({ dailyCapMinutes: 30, monthlyCapMinutes: null }),
      ],
    })
    const inResult = await t.service.clockIn(ACTOR, ORG, clockInInput)
    if (!inResult.success) throw new Error("clock-in failed")

    const result = await t.service.clockOut(
      ACTOR,
      ORG,
      inResult.data.id,
      clockOutInput
    )

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.overtimeMinutes).toBe(30)
  })

  it("without a shift in force, worked is the elapsed minutes and overtime is 0", async () => {
    const t = setup({ assignments: [] })
    const inResult = await t.service.clockIn(ACTOR, ORG, clockInInput)
    if (!inResult.success) throw new Error("clock-in failed")

    const result = await t.service.clockOut(
      ACTOR,
      ORG,
      inResult.data.id,
      clockOutInput
    )

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      shiftId: null,
      lateMinutes: 0,
      earlyMinutes: 0,
      workedMinutes: 520,
      overtimeMinutes: 0,
    })
  })

  it("refuses to clock out a closed record (409) and a check-out at or before check-in (422)", async () => {
    const t = setup()
    const record = await closedRecord(t)

    const closed = await t.service.clockOut(ACTOR, ORG, record.id, {
      checkOutAt: "2026-01-05T19:00:00Z",
    })
    expect(closed).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_RECORD_CLOSED,
    })

    const open = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      checkInAt: "2026-01-06T09:00:00Z",
      workDate: "2026-01-06",
    })
    expect(open.success).toBe(true)
    if (!open.success) return
    const tooEarly = await t.service.clockOut(ACTOR, ORG, open.data.id, {
      checkOutAt: "2026-01-06T09:00:00Z",
    })
    expect(tooEarly).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN,
    })
  })

  /* ----------------------------------------------------------- corrections: AC3 */

  it("refuses a correction for an OPEN record (409) and accepts one for a CLOSED record", async () => {
    const t = setup()
    const open = await t.service.clockIn(ACTOR, ORG, clockInInput)
    if (!open.success) throw new Error("clock-in failed")

    const refused = await t.service.createCorrection(ACTOR, ORG, {
      recordId: open.data.id,
      reason: "Too early",
    })
    expect(refused).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED,
    })

    const closed = await t.service.clockOut(ACTOR, ORG, open.data.id, clockOutInput)
    expect(closed.success).toBe(true)
    if (!closed.success) return
    const created = await t.service.createCorrection(ACTOR, ORG, {
      recordId: closed.data.id,
      reason: "Forgot to clock out",
      proposedCheckOutAt: "2026-01-05T17:30:00Z",
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data).toMatchObject({
      recordId: closed.data.id,
      status: "PENDING",
      requestedBy: ACTOR,
    })
    expect(t.activityLog.entries).toContainEqual(
      expect.objectContaining({
        action: "hr_attendance_correction.created",
        resourceId: created.data.id,
      })
    )
  })

  it("AC3: approving a correction applies the proposed values, recomputes the minutes and keeps the originals in the audit metadata", async () => {
    const t = setup()
    const record = await closedRecord(t)
    const created = await t.service.createCorrection(ACTOR, ORG, {
      recordId: record.id,
      reason: "Left early on paper",
      proposedCheckOutAt: "2026-01-05T17:30:00Z",
    })
    if (!created.success) throw new Error("correction create failed")

    const decided = await t.service.decideCorrection(
      "actor-2",
      ORG,
      created.data.id,
      { decision: "APPROVED", note: "Verified" }
    )

    expect(decided.success).toBe(true)
    if (!decided.success) return
    expect(decided.data.correction).toMatchObject({
      status: "APPROVED",
      decidedBy: "actor-2",
    })
    const after = await t.service.getRecord(ACTOR, ORG, record.id)
    expect(after.success).toBe(true)
    if (!after.success) return
    // New check-out 17:30 → worked 490 − 60 = 430, overtime 30.
    expect(after.data).toMatchObject({
      status: "CORRECTED",
      checkOutAt: "2026-01-05T17:30:00.000Z",
      workedMinutes: 430,
      overtimeMinutes: 30,
    })
    expect(t.activityLog.entries).toContainEqual(
      expect.objectContaining({
        action: "hr_attendance.corrected",
        resourceId: record.id,
        metadata: expect.objectContaining({
          correctionId: created.data.id,
          from: {
            workDate: "2026-01-05",
            checkInAt: "2026-01-05T09:20:00.000Z",
            checkOutAt: "2026-01-05T18:00:00.000Z",
          },
          to: {
            workDate: "2026-01-05",
            checkInAt: "2026-01-05T09:20:00.000Z",
            checkOutAt: "2026-01-05T17:30:00.000Z",
          },
        }),
      })
    )
  })

  it("rejecting a correction leaves the record untouched", async () => {
    const t = setup()
    const record = await closedRecord(t)
    const created = await t.service.createCorrection(ACTOR, ORG, {
      recordId: record.id,
      reason: "Typo",
      proposedCheckOutAt: "2026-01-05T17:30:00Z",
    })
    if (!created.success) throw new Error("correction create failed")

    const decided = await t.service.decideCorrection(
      "actor-2",
      ORG,
      created.data.id,
      { decision: "REJECTED", note: "No evidence" }
    )
    expect(decided.success).toBe(true)
    if (!decided.success) return
    expect(decided.data.correction.status).toBe("REJECTED")

    const after = await t.service.getRecord(ACTOR, ORG, record.id)
    expect(after.success).toBe(true)
    if (!after.success) return
    expect(after.data).toMatchObject({
      status: "CLOSED",
      checkOutAt: "2026-01-05T18:00:00.000Z",
    })
  })

  it("refuses a second decision (409) and self-approval (403)", async () => {
    const t = setup()
    const record = await closedRecord(t)
    const created = await t.service.createCorrection(ACTOR, ORG, {
      recordId: record.id,
      reason: "Typo",
    })
    if (!created.success) throw new Error("correction create failed")

    const self = await t.service.decideCorrection(ACTOR, ORG, created.data.id, {
      decision: "APPROVED",
    })
    expect(self).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL,
    })

    const decided = await t.service.decideCorrection(
      "actor-2",
      ORG,
      created.data.id,
      { decision: "APPROVED" }
    )
    expect(decided.success).toBe(true)

    const again = await t.service.decideCorrection(
      "actor-2",
      ORG,
      created.data.id,
      { decision: "APPROVED" }
    )
    expect(again).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED,
    })
  })

  /* ---------------------------------------------------------------- scope: AC4 */

  it("AC4: an 'own' actor sees only their own records (others read as 404, writes as 403)", async () => {
    const t = setup()
    t.permissions.deny("read_all:hr-attendance")
    t.scope.setScope("own", "employee-1")
    const mine = await closedRecord(t)
    const theirs = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      employeeId: "employee-2",
      checkInAt: "2026-01-05T09:00:00Z",
    })
    // The clock-in above runs as ACTOR (own = employee-1), so it is
    // refused; seed employee-2's record directly instead.
    expect(theirs.success).toBe(false)
    t.repository.records.set(
      "record-2",
      makeAttendanceRecordRow({
        id: "record-2",
        employeeId: "employee-2",
        workDate: "2026-01-05",
      })
    )

    const listed = await t.service.listRecords(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items.map((r) => r.id)).toEqual([mine.id])

    const hidden = await t.service.getRecord(ACTOR, ORG, "record-2")
    expect(hidden).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND,
    })

    const forbidden = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      employeeId: "employee-2",
      checkInAt: "2026-01-06T09:00:00Z",
      workDate: "2026-01-06",
    })
    expect(forbidden).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_ATTENDANCE_FORBIDDEN,
    })
  })

  it("AC4: a manager sees their direct reports as well as their own records", async () => {
    const t = setup()
    t.permissions.deny("read_all:hr-attendance")
    t.scope.setScope("direct-reports", "employee-1")
    const mine = await closedRecord(t)
    t.repository.records.set(
      "record-2",
      makeAttendanceRecordRow({
        id: "record-2",
        employeeId: "employee-2",
        workDate: "2026-01-05",
      })
    )

    const listed = await t.service.listRecords(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items.map((r) => r.id).sort()).toEqual(
      [mine.id, "record-2"].sort()
    )
  })

  it("AC4: read_all:hr-attendance bypasses the resolver (HR sees all)", async () => {
    const t = setup()
    // Default: the permission checker allows everything, so read_all
    // holds; the resolver is set to 'own' but must be bypassed.
    t.scope.setScope("own", "employee-1")
    const mine = await closedRecord(t)
    t.repository.records.set(
      "record-2",
      makeAttendanceRecordRow({
        id: "record-2",
        employeeId: "employee-2",
        workDate: "2026-01-05",
      })
    )

    const listed = await t.service.listRecords(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items.map((r) => r.id).sort()).toEqual(
      [mine.id, "record-2"].sort()
    )
  })

  it("AC4: a scoped actor with no linked employee row sees nothing", async () => {
    const t = setup()
    // Create the record first, while the actor is unscoped: clocking
    // in as a narrowed actor with no linked employee row is correctly
    // refused (HR_ATTENDANCE_FORBIDDEN), so the record cannot be
    // created after the scope is narrowed.
    await closedRecord(t)
    t.permissions.deny("read_all:hr-attendance")
    t.scope.setScope("own", null)

    const listed = await t.service.listRecords(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
    })
    expect(listed.success).toBe(true)
    if (!listed.success) return
    expect(listed.data.items).toHaveLength(0)
    expect(listed.data.total).toBe(0)
  })

  /* ------------------------------------------------------------- canDisable: AC5 */

  it("AC5: canDisable allows disabling when nothing blocks it", async () => {
    const t = setup()
    const result = await t.service.canDisable(ORG)
    expect(result).toEqual({ allowed: true, blockers: [] })
  })

  it("AC5: canDisable refuses with a PENDING correction", async () => {
    const t = setup()
    const record = await closedRecord(t)
    await t.service.createCorrection(ACTOR, ORG, {
      recordId: record.id,
      reason: "Typo",
    })

    const result = await t.service.canDisable(ORG)

    expect(result.allowed).toBe(false)
    expect(result.blockers).toEqual([
      {
        code: "HR_ATTENDANCE_HAS_PENDING_CORRECTIONS",
        what: "1 pending correction(s)",
        howMany: 1,
        link: "/hr/attendance/corrections?status=PENDING",
      },
    ])
  })

  it("canDisable refuses while a dependent module (hr_leave) is enabled", async () => {
    const t = setup()
    t.modules.setState("hr_leave", "enabled")

    const result = await t.service.canDisable(ORG)

    expect(result.allowed).toBe(false)
    expect(result.blockers).toEqual([
      {
        code: "HR_ATTENDANCE_DEPENDENT_MODULE_ENABLED",
        what: "hr_leave is enabled",
        howMany: 1,
        link: "/settings/modules",
      },
    ])
  })

  it("an OPEN record is not a canDisable blocker (disabling strands clock-out until re-enable)", async () => {
    const t = setup()
    const inResult = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(inResult.success).toBe(true)

    const result = await t.service.canDisable(ORG)

    expect(result).toEqual({ allowed: true, blockers: [] })
  })

  /* ------------------------------------------- calendars, holidays, rules */

  it("creates a holiday calendar and refuses a duplicate code (409)", async () => {
    const t = setup({ calendars: [makeHolidayCalendarRow()] })

    const created = await t.service.createHolidayCalendar(ACTOR, ORG, {
      code: "BRANCH",
      nameEn: "Branch calendar",
      nameAr: "تقويم الفرع",
      branchId: null,
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data).toMatchObject({ code: "BRANCH", status: "ACTIVE" })

    const clash = await t.service.createHolidayCalendar(ACTOR, ORG, {
      code: "MAIN",
      nameEn: "Other",
      nameAr: "أخرى",
      branchId: null,
    })
    expect(clash).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_HOLIDAY_CALENDAR_CODE_CONFLICT,
    })
  })

  it("refuses to delete a calendar that still has holidays (409)", async () => {
    const t = setup({
      calendars: [makeHolidayCalendarRow()],
    })
    const holiday = await t.service.createHoliday(ACTOR, ORG, {
      calendarId: "calendar-1",
      date: "2026-01-07",
      nameEn: "New Year",
      nameAr: "رأس السنة",
      paid: true,
    })
    expect(holiday.success).toBe(true)

    const result = await t.service.deleteHolidayCalendar(
      ACTOR,
      ORG,
      "calendar-1"
    )
    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_HOLIDAY_CALENDAR_REFERENCED,
    })
  })

  it("creates a holiday and refuses a second holiday on the same date in the same calendar (409)", async () => {
    const t = setup({ calendars: [makeHolidayCalendarRow()] })

    const first = await t.service.createHoliday(ACTOR, ORG, {
      calendarId: "calendar-1",
      date: "2026-01-07",
      nameEn: "New Year",
      nameAr: "رأس السنة",
      paid: true,
    })
    expect(first.success).toBe(true)

    const second = await t.service.createHoliday(ACTOR, ORG, {
      calendarId: "calendar-1",
      date: "2026-01-07",
      nameEn: "Other",
      nameAr: "أخرى",
      paid: false,
    })
    expect(second).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_HOLIDAY_DATE_CONFLICT,
    })
  })

  it("answers 404 when creating a holiday in a missing calendar", async () => {
    const t = setup()
    const result = await t.service.createHoliday(ACTOR, ORG, {
      calendarId: "calendar-gone",
      date: "2026-01-07",
      nameEn: "New Year",
      nameAr: "رأس السنة",
      paid: true,
    })
    expect(result).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND,
    })
  })

  it("creates an overtime rule with the multiplier as data and refuses an overlap (409)", async () => {
    const t = setup({ rules: [] })

    const created = await t.service.createOvertimeRule(ACTOR, ORG, {
      dayType: "HOLIDAY",
      multiplier: 2,
      dailyCapMinutes: null,
      monthlyCapMinutes: null,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
    })
    expect(created.success).toBe(true)
    if (!created.success) return
    expect(created.data).toMatchObject({ dayType: "HOLIDAY", multiplier: 2 })

    const overlap = await t.service.createOvertimeRule(ACTOR, ORG, {
      dayType: "HOLIDAY",
      multiplier: 1.5,
      dailyCapMinutes: null,
      monthlyCapMinutes: null,
      effectiveFrom: "2026-06-01",
      effectiveTo: null,
    })
    expect(overlap).toMatchObject({
      success: false,
      error: AttendanceErrorCode.HR_OVERTIME_RULE_OVERLAP,
    })
  })

  it("a holiday in force changes the day type used for the overtime rule (R6)", async () => {
    const t = setup({
      calendars: [makeHolidayCalendarRow()],
      rules: [
        makeOvertimeRuleRow({
          id: "rule-holiday",
          dayType: "HOLIDAY",
          dailyCapMinutes: 30,
          monthlyCapMinutes: null,
        }),
      ],
    })
    // No WORKDAY rule in force; the holiday rule caps at 30.
    await t.service.createHoliday(ACTOR, ORG, {
      calendarId: "calendar-1",
      date: "2026-01-05",
      nameEn: "Founding Day",
      nameAr: "يوم التأسيس",
      paid: true,
    })
    const inResult = await t.service.clockIn(ACTOR, ORG, clockInInput)
    if (!inResult.success) throw new Error("clock-in failed")

    const result = await t.service.clockOut(
      ACTOR,
      ORG,
      inResult.data.id,
      clockOutInput
    )

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.overtimeMinutes).toBe(30)
  })
})

describe("#1401 option B: request_change:hr-self on own row", () => {
  it("Employee-only actor clocks in for own record; another row and scope_all widening refused", async () => {
    const t = setup()
    t.permissions.deny("create:hr-attendance")
    t.permissions.deny("read_all:hr-attendance")
    t.scope.setScope("own", "employee-1")
    const own = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(own.success).toBe(true)
    const other = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      employeeId: "employee-2",
    })
    expect(other.success).toBe(false)
    t.scope.setScope("all", "employee-1")
    const widened = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      employeeId: "employee-2",
      checkInAt: "2026-01-06T09:20:00Z",
    })
    expect(widened.success).toBe(false)
  })
})

describe("#1837: request_change:hr-self clocks out own record", () => {
  it("Employee-only actor clocks out own record; another row and scope_all widening refused", async () => {
    const t = setup()
    const own = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(own.success).toBe(true)
    if (!own.success) throw new Error("clock-in failed")
    const other = await t.service.clockIn(ACTOR, ORG, {
      ...clockInInput,
      employeeId: "employee-2",
    })
    expect(other.success).toBe(true)
    if (!other.success) throw new Error("clock-in failed")
    // Shipped Employee shape: request_change only, no update.
    t.permissions.deny("update:hr-attendance")
    t.permissions.deny("read_all:hr-attendance")
    t.scope.setScope("all", "employee-1")
    const otherOut = await t.service.clockOut(
      ACTOR,
      ORG,
      other.data.id,
      clockOutInput
    )
    expect(otherOut.success).toBe(false)
    expect(t.repository.records.get(other.data.id)?.status).toBe("OPEN")
    t.scope.setScope("own", "employee-1")
    const ownOut = await t.service.clockOut(
      ACTOR,
      ORG,
      own.data.id,
      clockOutInput
    )
    expect(ownOut.success).toBe(true)
    if (!ownOut.success) throw new Error("clock-out failed")
    expect(ownOut.data.status).toBe("CLOSED")
  })

  it("without request_change:hr-self clock-out of own record is refused", async () => {
    const t = setup()
    const own = await t.service.clockIn(ACTOR, ORG, clockInInput)
    expect(own.success).toBe(true)
    if (!own.success) throw new Error("clock-in failed")
    t.permissions.deny("update:hr-attendance")
    t.permissions.deny("request_change:hr-self")
    t.scope.setScope("own", "employee-1")
    const refused = await t.service.clockOut(
      ACTOR,
      ORG,
      own.data.id,
      clockOutInput
    )
    expect(refused.success).toBe(false)
    expect(t.repository.records.get(own.data.id)?.status).toBe("OPEN")
  })
})
