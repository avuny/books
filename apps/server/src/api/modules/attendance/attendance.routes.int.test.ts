import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import type {
  AttendanceCorrectionDto,
  AttendanceCorrectionOffsetListResponse,
  AttendanceRecordDto,
  AttendanceRecordOffsetListResponse,
  HolidayCalendarDto,
  HolidayCalendarOffsetListResponse,
  HolidayDto,
  HolidayOffsetListResponse,
  OvertimeRuleDto,
  OvertimeRuleOffsetListResponse,
  ShiftAssignmentDto,
  ShiftAssignmentOffsetListResponse,
  ShiftDto,
  ShiftOffsetListResponse,
} from "@avuny/contracts/attendance"
import { AttendanceErrorCode } from "@avuny/contracts/attendance"
import type { OptionListResponse } from "@avuny/contracts"
import type { EmployeeDto } from "@avuny/contracts/employee"
import { organizationActivityLogs } from "@avuny/db"
import { db } from "../../db.js"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  createOrganization,
  enableHrCore,
  disableHrAttendance,
  enableHrAttendance,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../test-support/index.js"

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

describe("attendance routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  /** Fresh tenant with `hr_core` and `hr_attendance` enabled. */
  async function createHrTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableHrCore(org.id)
    await enableHrAttendance(org.id)
    return { owner, org }
  }

  /** Fresh tenant in Africa/Cairo, for the AC2 midnight-boundary test. */
  async function createCairoTenant(): Promise<{
    owner: TestUser
    org: TestOrganization
  }> {
    const owner = await createUser(t.app)
    const org = await createOrganization(owner, { timezone: "Africa/Cairo" })
    await enableHrCore(org.id)
    await enableHrAttendance(org.id)
    return { owner, org }
  }

  function base(orgId: string): string {
    return `/attendance/organizations/${orgId}/hr`
  }

  function employeeBase(orgId: string): string {
    return `/employee/organizations/${orgId}/hr/employees`
  }

  async function createEmployee(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<EmployeeDto> {
    const id = uniqueId()
    return expectOk(
      await owner.api.post<EmployeeDto>(employeeBase(org.id), {
        json: {
          firstNameEn: `Emp ${id}`,
          lastNameEn: "Test",
          firstNameAr: "موظف",
          lastNameAr: "اختبار",
          nationalId: `TEST-${id}`,
          birthDate: "1990-05-01",
          hireDate: "2026-01-05",
          ...overrides,
        },
      }),
      201
    )
  }

  async function createShift(
    owner: TestUser,
    org: TestOrganization,
    overrides: Record<string, unknown> = {}
  ): Promise<ShiftDto> {
    return expectOk(
      await owner.api.post<ShiftDto>(`${base(org.id)}/shifts`, {
        json: {
          code: "DAY",
          nameEn: "Day shift",
          nameAr: "وردية نهارية",
          startTime: "09:00",
          endTime: "17:00",
          breakMinutes: 60,
          graceMinutes: 15,
          crossesMidnight: false,
          weeklyOffDays: [5, 6],
          ...overrides,
        },
      }),
      201
    )
  }

  async function createAssignment(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    shiftId: string,
    overrides: Record<string, unknown> = {}
  ): Promise<ShiftAssignmentDto> {
    return expectOk(
      await owner.api.post<ShiftAssignmentDto>(
        `${base(org.id)}/shift-assignments`,
        {
          json: {
            employeeId,
            shiftId,
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
            ...overrides,
          },
        }
      ),
      201
    )
  }

  async function clockIn(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string,
    checkInAt: string,
    workDate = "2026-01-05"
  ): Promise<AttendanceRecordDto> {
    return expectOk(
      await owner.api.post<AttendanceRecordDto>(
        `${base(org.id)}/attendance/clock-in`,
        {
          json: {
            employeeId,
            workDate,
            checkInAt,
            source: "WEB",
          },
        }
      ),
      201
    )
  }

  async function clockOut(
    owner: TestUser,
    org: TestOrganization,
    recordId: string,
    checkOutAt: string
  ): Promise<AttendanceRecordDto> {
    return expectOk(
      await owner.api.post<AttendanceRecordDto>(
        `${base(org.id)}/attendance/${recordId}/clock-out`,
        { json: { checkOutAt } }
      ),
      200
    )
  }

  /** Clock in and out on 2026-01-05 (09:20 in, 18:00 out). */
  async function closedRecord(
    owner: TestUser,
    org: TestOrganization,
    employeeId: string
  ): Promise<AttendanceRecordDto> {
    const record = await clockIn(owner, org, employeeId, "2026-01-05T09:20:00Z")
    return clockOut(owner, org, record.id, "2026-01-05T18:00:00Z")
  }

  /* ------------------------------------------------------------------ Authentication */
  describe("authentication", () => {
    it("rejects every attendance route without a token", async () => {
      const b = base(ZERO_ORG)
      const id = randomUUID()
      expectFailure(await t.anonymous.get(`${b}/shifts`), 401)
      expectFailure(await t.anonymous.get(`${b}/shifts/options`), 401)
      expectFailure(await t.anonymous.post(`${b}/shifts`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/shifts/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${b}/shifts/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${b}/shifts/${id}`), 401)
      expectFailure(await t.anonymous.get(`${b}/shift-assignments`), 401)
      expectFailure(
        await t.anonymous.post(`${b}/shift-assignments`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${b}/attendance/clock-in`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${b}/attendance/${id}/clock-out`, {
          json: {},
        }),
        401
      )
      expectFailure(await t.anonymous.get(`${b}/attendance`), 401)
      expectFailure(await t.anonymous.get(`${b}/attendance/${id}`), 401)
      expectFailure(
        await t.anonymous.post(`${b}/attendance/corrections`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.get(`${b}/attendance/corrections`), 401)
      expectFailure(
        await t.anonymous.get(`${b}/attendance/corrections/${id}`),
        401
      )
      expectFailure(
        await t.anonymous.post(
          `${b}/attendance/corrections/${id}/decide`,
          { json: {} }
        ),
        401
      )
      expectFailure(await t.anonymous.get(`${b}/holiday-calendars`), 401)
      expectFailure(
        await t.anonymous.post(`${b}/holiday-calendars`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.get(`${b}/holidays`), 401)
      expectFailure(await t.anonymous.post(`${b}/holidays`, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${b}/overtime-rules`), 401)
      expectFailure(
        await t.anonymous.post(`${b}/overtime-rules`, { json: {} }),
        401
      )
    })
  })

  /* ------------------------------------------------------------------ Authorization */
  describe("authorization", () => {
    it("rejects a user outside the organization on every read and write", async () => {
      const { owner, org } = await createHrTenant()
      const outsider = await createUser(t.app)
      const employee = await createEmployee(owner, org)
      const shift = await createShift(owner, org)
      const b = base(org.id)

      // Reads: 403 (the permission check runs before any data is touched).
      expectFailure(await outsider.api.get(`${b}/shifts`), 403)
      expectFailure(await outsider.api.get(`${b}/shifts/options`), 403)
      expectFailure(await outsider.api.get(`${b}/shifts/${shift.id}`), 403)
      expectFailure(await outsider.api.get(`${b}/shift-assignments`), 403)
      expectFailure(await outsider.api.get(`${b}/attendance`), 403)
      expectFailure(await outsider.api.get(`${b}/attendance/corrections`), 403)
      expectFailure(await outsider.api.get(`${b}/holiday-calendars`), 403)
      expectFailure(await outsider.api.get(`${b}/holidays`), 403)
      expectFailure(await outsider.api.get(`${b}/overtime-rules`), 403)

      // Writes: 403.
      expectFailure(
        await outsider.api.post(`${b}/shifts`, {
          json: {
            code: "NOPE",
            nameEn: "Nope",
            nameAr: "لا",
            startTime: "09:00",
            endTime: "17:00",
          },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/attendance/clock-in`, {
          json: {
            employeeId: employee.id,
            workDate: "2026-01-05",
            checkInAt: "2026-01-05T09:00:00Z",
            source: "WEB",
          },
        }),
        403
      )
      expectFailure(
        await outsider.api.post(`${b}/holiday-calendars`, {
          json: { code: "NOPE", nameEn: "Nope", nameAr: "لا" },
        }),
        403
      )
    })
  })

  /* ------------------------------------------------------------------ Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_attendance is disabled but leaves reads open", async () => {
      // Since #1919 a fresh org starts on Pro, which includes hr_attendance, so the module is disabled
      // explicitly: this test is about the gate, not about what the starting plan happens to grant.
      const { owner, org } = await createHrTenant()
      await disableHrAttendance(org.id)
      const b = base(org.id)

      await expectFailure(
        await owner.api.post(`${b}/shifts`, {
          json: {
            code: "DAY",
            nameEn: "Day shift",
            nameAr: "وردية نهارية",
            startTime: "09:00",
            endTime: "17:00",
          },
        }),
        403,
        AttendanceErrorCode.HR_SHIFT_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${b}/attendance/clock-in`, {
          json: {
            employeeId: randomUUID(),
            workDate: "2026-01-05",
            checkInAt: "2026-01-05T09:00:00Z",
            source: "WEB",
          },
        }),
        403,
        AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${b}/holiday-calendars`, {
          json: { code: "MAIN", nameEn: "Main", nameAr: "رئيسي" },
        }),
        403,
        AttendanceErrorCode.HR_HOLIDAY_MODULE_DISABLED
      )
      await expectFailure(
        await owner.api.post(`${b}/overtime-rules`, {
          json: {
            dayType: "WORKDAY",
            multiplier: 1.5,
            effectiveFrom: "2026-01-01",
          },
        }),
        403,
        AttendanceErrorCode.HR_OVERTIME_RULE_MODULE_DISABLED
      )

      // Reads are NOT gated: data stays readable while disabled.
      const list = expectOk(
        await owner.api.get<ShiftOffsetListResponse>(`${b}/shifts`, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.total).toBe(0)
    })

    it("retains data while disabled and restores writes on re-enable (H11)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const b = base(org.id)
      const record = await clockIn(
        owner,
        org,
        employee.id,
        "2026-01-05T09:20:00Z"
      )

      await disableHrAttendance(org.id)

      await expectFailure(
        await owner.api.post(`${b}/attendance/${record.id}/clock-out`, {
          json: { checkOutAt: "2026-01-05T18:00:00Z" },
        }),
        403,
        AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED
      )

      // Reads stay open and see the exact prior row.
      const fetched = expectOk(
        await owner.api.get<AttendanceRecordDto>(
          `${b}/attendance/${record.id}`
        ),
        200
      )
      expect(fetched).toMatchObject({
        id: record.id,
        workDate: "2026-01-05",
        status: "OPEN",
      })

      // Re-enable restores the exact prior state: same row, writes work.
      await enableHrAttendance(org.id)
      const closed = await clockOut(
        owner,
        org,
        record.id,
        "2026-01-05T18:00:00Z"
      )
      expect(closed.status).toBe("CLOSED")
    })
  })

  /* ------------------------------------------------------------------ Shifts */
  describe("shifts", () => {
    it("creates, reads, lists, options, updates, deletes, then 404s", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)

      const created = await createShift(owner, org)
      expect(created).toMatchObject({
        orgId: org.id,
        code: "DAY",
        status: "ACTIVE",
        startTime: "09:00",
        endTime: "17:00",
        breakMinutes: 60,
        graceMinutes: 15,
        weeklyOffDays: [5, 6],
      })

      const fetched = expectOk(
        await owner.api.get<ShiftDto>(`${b}/shifts/${created.id}`),
        200
      )
      expect(fetched.id).toBe(created.id)

      const list = expectOk(
        await owner.api.get<ShiftOffsetListResponse>(`${b}/shifts`, {
          query: { page: 1, pageSize: 20 },
        }),
        200
      )
      expect(list.items.map((s) => s.id)).toContain(created.id)

      const options = expectOk(
        await owner.api.get<OptionListResponse>(`${b}/shifts/options`, {
          query: { limit: 10 },
        }),
        200
      )
      expect(options.items.map((o) => o.id)).toContain(created.id)
      expect(options.items.find((o) => o.id === created.id)?.name).toBe(
        "Day shift"
      )

      const updated = expectOk(
        await owner.api.patch<ShiftDto>(`${b}/shifts/${created.id}`, {
          json: { nameEn: "Day shift updated" },
        }),
        200
      )
      expect(updated.nameEn).toBe("Day shift updated")

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(`${b}/shifts/${created.id}`),
        200
      )
      expect(deleted.id).toBe(created.id)

      await expectFailure(
        await owner.api.get(`${b}/shifts/${created.id}`),
        404,
        AttendanceErrorCode.HR_SHIFT_NOT_FOUND
      )
    })

    it("refuses a duplicate code (409) and a shift ending before it starts without crossesMidnight (422)", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)
      await createShift(owner, org)

      await expectFailure(
        await owner.api.post(`${b}/shifts`, {
          json: {
            code: "DAY",
            nameEn: "Another day",
            nameAr: "يوم آخر",
            startTime: "08:00",
            endTime: "16:00",
          },
        }),
        409,
        AttendanceErrorCode.HR_SHIFT_CODE_CONFLICT
      )

      await expectFailure(
        await owner.api.post(`${b}/shifts`, {
          json: {
            code: "BAD",
            nameEn: "Bad shift",
            nameAr: "وردية سيئة",
            startTime: "22:00",
            endTime: "06:00",
          },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })

    it("refuses to delete a shift still assigned to employees (409)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const shift = await createShift(owner, org)
      const b = base(org.id)
      await createAssignment(owner, org, employee.id, shift.id)

      await expectFailure(
        await owner.api.delete(`${b}/shifts/${shift.id}`),
        409,
        AttendanceErrorCode.HR_SHIFT_REFERENCED
      )
    })
  })

  /* ------------------------------------------------------- Shift assignments */
  describe("shift assignments", () => {
    it("creates, lists, gets, updates and deletes", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const shift = await createShift(owner, org)
      const b = base(org.id)

      const created = await createAssignment(
        owner,
        org,
        employee.id,
        shift.id
      )
      expect(created).toMatchObject({
        orgId: org.id,
        employeeId: employee.id,
        shiftId: shift.id,
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
      })

      const fetched = expectOk(
        await owner.api.get<ShiftAssignmentDto>(
          `${b}/shift-assignments/${created.id}`
        ),
        200
      )
      expect(fetched.id).toBe(created.id)

      const list = expectOk(
        await owner.api.get<ShiftAssignmentOffsetListResponse>(
          `${b}/shift-assignments`,
          { query: { page: 1, pageSize: 20, employeeId: employee.id } }
        ),
        200
      )
      expect(list.items.map((a) => a.id)).toContain(created.id)

      const updated = expectOk(
        await owner.api.patch<ShiftAssignmentDto>(
          `${b}/shift-assignments/${created.id}`,
          { json: { effectiveTo: "2026-12-31" } }
        ),
        200
      )
      expect(updated.effectiveTo).toBe("2026-12-31")

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(
          `${b}/shift-assignments/${created.id}`
        ),
        200
      )
      expect(deleted.id).toBe(created.id)

      await expectFailure(
        await owner.api.get(`${b}/shift-assignments/${created.id}`),
        404,
        AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_NOT_FOUND
      )
    })

    it("refuses overlaps (409) and unknown employees/shifts (404)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const shift = await createShift(owner, org)
      const b = base(org.id)
      const first = await createAssignment(owner, org, employee.id, shift.id)

      await expectFailure(
        await owner.api.post(`${b}/shift-assignments`, {
          json: {
            employeeId: employee.id,
            shiftId: shift.id,
            effectiveFrom: "2026-06-01",
            effectiveTo: null,
          },
        }),
        409,
        AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP
      )

      await expectFailure(
        await owner.api.post(`${b}/shift-assignments`, {
          json: {
            employeeId: randomUUID(),
            shiftId: shift.id,
            effectiveFrom: "2026-02-01",
            effectiveTo: null,
          },
        }),
        404,
        AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND
      )

      await expectFailure(
        await owner.api.post(`${b}/shift-assignments`, {
          json: {
            employeeId: employee.id,
            shiftId: randomUUID(),
            effectiveFrom: "2026-02-01",
            effectiveTo: null,
          },
        }),
        404,
        AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND
      )

      // Ending the first assignment frees the range; moving the second
      // one back into it is refused again.
      await expectOk(
        await owner.api.patch<ShiftAssignmentDto>(
          `${b}/shift-assignments/${first.id}`,
          { json: { effectiveTo: "2026-05-31" } }
        ),
        200
      )
      const second = await createAssignment(owner, org, employee.id, shift.id, {
        effectiveFrom: "2026-06-01",
      })
      await expectFailure(
        await owner.api.patch<ShiftAssignmentDto>(
          `${b}/shift-assignments/${second.id}`,
          { json: { effectiveFrom: "2026-05-01" } }
        ),
        409,
        AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP
      )
    })
  })

  /* ------------------------------------------------------- Records: AC1, AC2, R5 */
  describe("attendance records", () => {
    it("AC1: clock in/out computes late / worked / overtime from the shift in force", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const shift = await createShift(owner, org)
      const b = base(org.id)
      await createAssignment(owner, org, employee.id, shift.id)
      await expectOk(
        await owner.api.post<OvertimeRuleDto>(`${b}/overtime-rules`, {
          json: {
            dayType: "WORKDAY",
            multiplier: 1.5,
            dailyCapMinutes: 120,
            monthlyCapMinutes: 600,
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
          },
        }),
        201
      )

      const record = await clockIn(
        owner,
        org,
        employee.id,
        "2026-01-05T09:20:00Z"
      )
      expect(record).toMatchObject({
        orgId: org.id,
        employeeId: employee.id,
        workDate: "2026-01-05",
        status: "OPEN",
        checkOutAt: null,
        lateMinutes: null,
      })

      const closed = await clockOut(
        owner,
        org,
        record.id,
        "2026-01-05T18:00:00Z"
      )
      // In 09:20 → late 5 (15-minute grace); out 18:00 → worked 460,
      // overtime 60 (daily cap 120).
      expect(closed).toMatchObject({
        status: "CLOSED",
        shiftId: shift.id,
        lateMinutes: 5,
        earlyMinutes: 0,
        workedMinutes: 460,
        overtimeMinutes: 60,
      })

      const fetched = expectOk(
        await owner.api.get<AttendanceRecordDto>(
          `${b}/attendance/${record.id}`
        ),
        200
      )
      expect(fetched).toMatchObject({ id: record.id, status: "CLOSED" })

      const list = expectOk(
        await owner.api.get<AttendanceRecordOffsetListResponse>(
          `${b}/attendance`,
          {
            query: {
              page: 1,
              pageSize: 20,
              workDateFrom: "2026-01-05",
              workDateTo: "2026-01-05",
              status: "CLOSED",
            },
          }
        ),
        200
      )
      expect(list.items.map((r) => r.id)).toContain(record.id)
    })

    it("AC2: a 23:30 UTC check-in lands on the next business day in Africa/Cairo", async () => {
      const { owner, org } = await createCairoTenant()
      const employee = await createEmployee(owner, org)

      const record = await clockIn(
        owner,
        org,
        employee.id,
        "2026-01-05T23:30:00Z"
      )

      // 23:30 UTC is 01:30 the next day in Cairo.
      expect(record.workDate).toBe("2026-01-06")
    })

    it("R5: refuses a second open check-in for one employee and date (409)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const b = base(org.id)
      await clockIn(owner, org, employee.id, "2026-01-05T09:20:00Z")

      await expectFailure(
        await owner.api.post(`${b}/attendance/clock-in`, {
          json: {
            employeeId: employee.id,
            workDate: "2026-01-05",
            checkInAt: "2026-01-05T10:00:00Z",
            source: "WEB",
          },
        }),
        409,
        AttendanceErrorCode.HR_ATTENDANCE_ALREADY_CHECKED_IN
      )
    })

    it("refuses to clock out a closed record (409) and a check-out at or before check-in (422)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const b = base(org.id)
      const record = await closedRecord(owner, org, employee.id)

      await expectFailure(
        await owner.api.post(`${b}/attendance/${record.id}/clock-out`, {
          json: { checkOutAt: "2026-01-05T19:00:00Z" },
        }),
        409,
        AttendanceErrorCode.HR_ATTENDANCE_RECORD_CLOSED
      )

      const open = await clockIn(
        owner,
        org,
        employee.id,
        "2026-01-06T09:00:00Z",
        "2026-01-06"
      )
      await expectFailure(
        await owner.api.post(`${b}/attendance/${open.id}/clock-out`, {
          json: { checkOutAt: "2026-01-06T09:00:00Z" },
        }),
        422,
        AttendanceErrorCode.HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN
      )
    })

    it("returns 404 for an unknown record", async () => {
      const { owner, org } = await createHrTenant()
      await expectFailure(
        await owner.api.get(`${base(org.id)}/attendance/${randomUUID()}`),
        404,
        AttendanceErrorCode.HR_ATTENDANCE_RECORD_NOT_FOUND
      )
    })
  })

  /* ----------------------------------------------------------- Corrections: AC3 */
  describe("attendance corrections", () => {
    it("requests a correction for a closed record, refuses one for an open record, and refuses self-approval", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const b = base(org.id)
      const open = await clockIn(
        owner,
        org,
        employee.id,
        "2026-01-05T09:20:00Z"
      )

      await expectFailure(
        await owner.api.post(`${b}/attendance/corrections`, {
          json: {
            recordId: open.id,
            reason: "Too early to correct",
            proposedCheckOutAt: "2026-01-05T17:30:00Z",
          },
        }),
        409,
        AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED
      )

      const record = await clockOut(
        owner,
        org,
        open.id,
        "2026-01-05T18:00:00Z"
      )
      const created = expectOk(
        await owner.api.post<AttendanceCorrectionDto>(
          `${b}/attendance/corrections`,
          {
            json: {
              recordId: record.id,
              reason: "Forgot to clock out",
              proposedCheckOutAt: "2026-01-05T17:30:00Z",
            },
          }
        ),
        201
      )
      expect(created).toMatchObject({
        recordId: record.id,
        status: "PENDING",
      })

      const fetched = expectOk(
        await owner.api.get<AttendanceCorrectionDto>(
          `${b}/attendance/corrections/${created.id}`
        ),
        200
      )
      expect(fetched.id).toBe(created.id)

      const list = expectOk(
        await owner.api.get<AttendanceCorrectionOffsetListResponse>(
          `${b}/attendance/corrections`,
          { query: { page: 1, pageSize: 20, status: "PENDING" } }
        ),
        200
      )
      expect(list.items.map((c) => c.id)).toContain(created.id)

      // The requester cannot decide their own correction (H12) — and
      // over HTTP there is no second org member to decide it (the
      // member fixture is #464's), so approve/reject happy paths are
      // covered in `__tests__/attendance.service.spec.ts`.
      await expectFailure(
        await owner.api.post(
          `${b}/attendance/corrections/${created.id}/decide`,
          { json: { decision: "APPROVED", note: "Verified" } }
        ),
        403,
        AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL
      )

      await expectFailure(
        await owner.api.post(
          `${b}/attendance/corrections/${randomUUID()}/decide`,
          { json: { decision: "APPROVED" } }
        ),
        404,
        AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_NOT_FOUND
      )
    })

    it("rejects a correction with no proposed value (422)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const b = base(org.id)
      const record = await closedRecord(owner, org, employee.id)

      await expectFailure(
        await owner.api.post(`${b}/attendance/corrections`, {
          json: { recordId: record.id, reason: "No proposal here" },
        }),
        422,
        "VALIDATION_ERROR"
      )
    })
  })

  /* ------------------------------------------- Calendars, holidays, rules */
  describe("holiday calendars, holidays and overtime rules", () => {
    it("runs the calendar + holiday lifecycle, refusing duplicate codes/dates and referenced deletes", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)

      const calendar = expectOk(
        await owner.api.post<HolidayCalendarDto>(`${b}/holiday-calendars`, {
          json: {
            code: "MAIN",
            nameEn: "Main calendar",
            nameAr: "التقويم الرئيسي",
            branchId: null,
          },
        }),
        201
      )
      expect(calendar).toMatchObject({ code: "MAIN", status: "ACTIVE" })

      await expectFailure(
        await owner.api.post(`${b}/holiday-calendars`, {
          json: {
            code: "MAIN",
            nameEn: "Duplicate",
            nameAr: "مكرر",
            branchId: null,
          },
        }),
        409,
        AttendanceErrorCode.HR_HOLIDAY_CALENDAR_CODE_CONFLICT
      )

      const options = expectOk(
        await owner.api.get<OptionListResponse>(
          `${b}/holiday-calendars/options`,
          { query: { limit: 10 } }
        ),
        200
      )
      expect(options.items.map((o) => o.id)).toContain(calendar.id)

      const list = expectOk(
        await owner.api.get<HolidayCalendarOffsetListResponse>(
          `${b}/holiday-calendars`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(list.items.map((c) => c.id)).toContain(calendar.id)

      const holiday = expectOk(
        await owner.api.post<HolidayDto>(`${b}/holidays`, {
          json: {
            calendarId: calendar.id,
            date: "2026-01-07",
            nameEn: "New Year",
            nameAr: "رأس السنة",
            paid: true,
          },
        }),
        201
      )
      expect(holiday).toMatchObject({
        calendarId: calendar.id,
        date: "2026-01-07",
        paid: true,
      })

      await expectFailure(
        await owner.api.post(`${b}/holidays`, {
          json: {
            calendarId: calendar.id,
            date: "2026-01-07",
            nameEn: "Other",
            nameAr: "أخرى",
            paid: false,
          },
        }),
        409,
        AttendanceErrorCode.HR_HOLIDAY_DATE_CONFLICT
      )

      const holidayList = expectOk(
        await owner.api.get<HolidayOffsetListResponse>(`${b}/holidays`, {
          query: { page: 1, pageSize: 20, calendarId: calendar.id },
        }),
        200
      )
      expect(holidayList.items.map((h) => h.id)).toContain(holiday.id)

      const updatedHoliday = expectOk(
        await owner.api.patch<HolidayDto>(`${b}/holidays/${holiday.id}`, {
          json: { nameEn: "New Year Day" },
        }),
        200
      )
      expect(updatedHoliday.nameEn).toBe("New Year Day")

      await expectFailure(
        await owner.api.delete(`${b}/holiday-calendars/${calendar.id}`),
        409,
        AttendanceErrorCode.HR_HOLIDAY_CALENDAR_REFERENCED
      )

      const deletedHoliday = expectOk(
        await owner.api.delete<{ id: string }>(`${b}/holidays/${holiday.id}`),
        200
      )
      expect(deletedHoliday.id).toBe(holiday.id)

      const deletedCalendar = expectOk(
        await owner.api.delete<{ id: string }>(
          `${b}/holiday-calendars/${calendar.id}`
        ),
        200
      )
      expect(deletedCalendar.id).toBe(calendar.id)

      await expectFailure(
        await owner.api.get(`${b}/holiday-calendars/${calendar.id}`),
        404,
        AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND
      )
    })

    it("answers 404 when creating a holiday in a missing calendar", async () => {
      const { owner, org } = await createHrTenant()
      await expectFailure(
        await owner.api.post(`${base(org.id)}/holidays`, {
          json: {
            calendarId: randomUUID(),
            date: "2026-01-07",
            nameEn: "New Year",
            nameAr: "رأس السنة",
            paid: true,
          },
        }),
        404,
        AttendanceErrorCode.HR_HOLIDAY_CALENDAR_NOT_FOUND
      )
    })

    it("runs the overtime-rule lifecycle and refuses overlaps", async () => {
      const { owner, org } = await createHrTenant()
      const b = base(org.id)

      const created = expectOk(
        await owner.api.post<OvertimeRuleDto>(`${b}/overtime-rules`, {
          json: {
            dayType: "HOLIDAY",
            multiplier: 2,
            dailyCapMinutes: null,
            monthlyCapMinutes: null,
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
          },
        }),
        201
      )
      expect(created).toMatchObject({ dayType: "HOLIDAY", multiplier: 2 })

      await expectFailure(
        await owner.api.post(`${b}/overtime-rules`, {
          json: {
            dayType: "HOLIDAY",
            multiplier: 1.5,
            effectiveFrom: "2026-06-01",
            effectiveTo: null,
          },
        }),
        409,
        AttendanceErrorCode.HR_OVERTIME_RULE_OVERLAP
      )

      const list = expectOk(
        await owner.api.get<OvertimeRuleOffsetListResponse>(
          `${b}/overtime-rules`,
          { query: { page: 1, pageSize: 20, dayType: "HOLIDAY" } }
        ),
        200
      )
      expect(list.items.map((r) => r.id)).toContain(created.id)

      const updated = expectOk(
        await owner.api.patch<OvertimeRuleDto>(
          `${b}/overtime-rules/${created.id}`,
          { json: { dailyCapMinutes: 90 } }
        ),
        200
      )
      expect(updated.dailyCapMinutes).toBe(90)

      const deleted = expectOk(
        await owner.api.delete<{ id: string }>(
          `${b}/overtime-rules/${created.id}`
        ),
        200
      )
      expect(deleted.id).toBe(created.id)

      await expectFailure(
        await owner.api.get(`${b}/overtime-rules/${created.id}`),
        404,
        AttendanceErrorCode.HR_OVERTIME_RULE_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------ Tenant isolation */
  describe("tenant isolation", () => {
    it("keeps Org A's shift and record out of Org B (H14)", async () => {
      const { owner: ownerA, org: orgA } = await createHrTenant()
      const { owner: ownerB, org: orgB } = await createHrTenant()
      const employeeA = await createEmployee(ownerA, orgA)
      const shiftA = await createShift(ownerA, orgA)
      const recordA = await clockIn(
        ownerA,
        orgA,
        employeeA.id,
        "2026-01-05T09:20:00Z"
      )

      // Owner B cannot read it (403, not 404: existence is not hidden).
      await expectFailure(
        await ownerB.api.get(`${base(orgA.id)}/shifts/${shiftA.id}`),
        403
      )
      await expectFailure(
        await ownerB.api.get(`${base(orgA.id)}/attendance/${recordA.id}`),
        403
      )

      const listB = expectOk(
        await ownerB.api.get<ShiftOffsetListResponse>(
          `${base(orgB.id)}/shifts`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(listB.items.map((s) => s.id)).not.toContain(shiftA.id)

      const recordsB = expectOk(
        await ownerB.api.get<AttendanceRecordOffsetListResponse>(
          `${base(orgB.id)}/attendance`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(recordsB.items.map((r) => r.id)).not.toContain(recordA.id)
    })
  })

  /* ------------------------------------------------------------------ Audit log */
  describe("audit log", () => {
    it("writes hr_attendance.created/updated and correction rows (H13)", async () => {
      const { owner, org } = await createHrTenant()
      const employee = await createEmployee(owner, org)
      const b = base(org.id)
      const record = await closedRecord(owner, org, employee.id)
      const correction = expectOk(
        await owner.api.post<AttendanceCorrectionDto>(
          `${b}/attendance/corrections`,
          {
            json: {
              recordId: record.id,
              reason: "Forgot to clock out",
              proposedCheckOutAt: "2026-01-05T17:30:00Z",
            },
          }
        ),
        201
      )

      const recordRows = await db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, org.id),
            eq(organizationActivityLogs.resourceId, record.id)
          )
        )
      expect(recordRows.map((r) => r.action).sort()).toEqual([
        "hr_attendance.created",
        "hr_attendance.updated",
      ])

      const correctionRows = await db
        .select()
        .from(organizationActivityLogs)
        .where(
          and(
            eq(organizationActivityLogs.orgId, org.id),
            eq(organizationActivityLogs.resourceId, correction.id)
          )
        )
      expect(correctionRows.map((r) => r.action)).toEqual([
        "hr_attendance_correction.created",
      ])
    })
  })

  /* ------------------------------------------------------------------ Scope */
  describe("scope", () => {
    it("owner (all scope) sees every record in the org (D-EMP-8)", async () => {
      const { owner, org } = await createHrTenant()
      const first = await createEmployee(owner, org)
      const second = await createEmployee(owner, org)
      const firstRecord = await clockIn(
        owner,
        org,
        first.id,
        "2026-01-05T09:20:00Z"
      )
      const secondRecord = await clockIn(
        owner,
        org,
        second.id,
        "2026-01-05T09:20:00Z"
      )

      const list = expectOk(
        await owner.api.get<AttendanceRecordOffsetListResponse>(
          `${base(org.id)}/attendance`,
          { query: { page: 1, pageSize: 20 } }
        ),
        200
      )
      expect(list.total).toBe(2)
      expect(list.items.map((r) => r.id).sort()).toEqual(
        [firstRecord.id, secondRecord.id].sort()
      )
    })

    // NOTE — "own" and "direct-reports" over HTTP need scoped role
    // grants (D-HR-22, #464): no scoped grants exist yet, so the
    // default resolver returns "all" for every actor, and
    // HR_ATTENDANCE_FORBIDDEN is not reachable over HTTP. Both scopes
    // are covered in `__tests__/attendance.service.spec.ts` with
    // FakeScopeResolver; add HTTP tests here when #464 lands the
    // grants and a member fixture. The same fixture gap is why
    // correction approval (a second org member must decide) and
    // HR_ATTENDANCE_RECORD_NOT_OPEN (clock-out of a CORRECTED record)
    // and HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED are unit-tested
    // only, and why canDisable (AC5, no route of its own) is covered
    // in the service spec.
  })
})
