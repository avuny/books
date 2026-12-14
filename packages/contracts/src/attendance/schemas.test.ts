import { describe, expect, it } from "vitest"
import {
  AttendanceCorrectionDtoSchema,
  AttendanceRecordDtoSchema,
  AttendanceRecordOffsetListQuerySchema,
  ClockInSchema,
  ClockOutSchema,
  CreateAttendanceCorrectionSchema,
  CreateHolidayCalendarSchema,
  CreateHolidaySchema,
  CreateOvertimeRuleSchema,
  CreateShiftAssignmentSchema,
  CreateShiftSchema,
  DecideAttendanceCorrectionSchema,
  HolidayDtoSchema,
  OvertimeRuleDtoSchema,
  ShiftAssignmentDtoSchema,
  ShiftDtoSchema,
  ShiftOffsetListQuerySchema,
  UpdateHolidayCalendarSchema,
  UpdateOvertimeRuleSchema,
  UpdateShiftAssignmentSchema,
  UpdateShiftSchema,
} from "./schemas.js"

const employeeId = "33333333-3333-4333-8333-333333333333"
const shiftId = "11111111-1111-4111-8111-111111111111"
const recordId = "22222222-2222-4222-8222-222222222222"
const calendarId = "44444444-4444-4444-8444-444444444444"
const orgId = "66666666-6666-4666-8666-666666666666"

const createShiftInput = {
  code: "DAY",
  nameEn: "Day shift",
  nameAr: "وردية نهارية",
  startTime: "08:00",
  endTime: "16:00",
  breakMinutes: 30,
  graceMinutes: 10,
  crossesMidnight: false,
  weeklyOffDays: [5, 6],
}

describe("attendance schemas", () => {
  it("create shift requires code, names and times, and defaults the rest (SPEC §3)", () => {
    const parsed = CreateShiftSchema.parse({
      code: "DAY",
      nameEn: "Day shift",
      nameAr: "وردية نهارية",
      startTime: "08:00",
      endTime: "16:00",
    })
    expect(parsed.breakMinutes).toBe(0)
    expect(parsed.graceMinutes).toBe(0)
    expect(parsed.crossesMidnight).toBe(false)
    expect(parsed.weeklyOffDays).toEqual([])
    expect(CreateShiftSchema.safeParse({ ...createShiftInput }).success).toBe(
      true,
    )
    expect(
      CreateShiftSchema.safeParse({ ...createShiftInput, startTime: "8:00" })
        .success,
    ).toBe(false)
    expect(
      CreateShiftSchema.safeParse({ ...createShiftInput, weeklyOffDays: [5, 5] })
        .success,
    ).toBe(false)
  })

  it("create shift refuses an overnight shift that does not cross midnight", () => {
    expect(
      CreateShiftSchema.safeParse({
        ...createShiftInput,
        startTime: "22:00",
        endTime: "06:00",
        crossesMidnight: false,
      }).success,
    ).toBe(false)
    expect(
      CreateShiftSchema.parse({
        ...createShiftInput,
        startTime: "22:00",
        endTime: "06:00",
        crossesMidnight: true,
      }).crossesMidnight,
    ).toBe(true)
  })

  it("update shift accepts a partial patch and rejects an empty one", () => {
    expect(UpdateShiftSchema.parse({ graceMinutes: 15 }).graceMinutes).toBe(15)
    expect(UpdateShiftSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateShiftSchema.parse({ weeklyOffDays: [5] }).weeklyOffDays,
    ).toEqual([5])
  })

  it("shift list query defaults to page 1 / 20 and accepts a status filter", () => {
    const parsed = ShiftOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(parsed.search).toBeUndefined()
    expect(
      ShiftOffsetListQuerySchema.parse({ status: "INACTIVE" }).status,
    ).toBe("INACTIVE")
    expect(
      ShiftOffsetListQuerySchema.safeParse({ pageSize: 101 }).success,
    ).toBe(false)
  })

  it("shift DTO round-trips a full shift", () => {
    const dto = {
      id: shiftId,
      orgId,
      code: "DAY",
      nameEn: "Day shift",
      nameAr: "وردية نهارية",
      startTime: "08:00",
      endTime: "16:00",
      breakMinutes: 30,
      graceMinutes: 10,
      crossesMidnight: false,
      weeklyOffDays: [5, 6],
      status: "ACTIVE",
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(ShiftDtoSchema.parse(dto)).toEqual(dto)
  })

  it("create shift assignment requires employee, shift and an effective range", () => {
    const parsed = CreateShiftAssignmentSchema.parse({
      employeeId,
      shiftId,
      effectiveFrom: "2026-01-01",
    })
    expect(parsed.effectiveTo).toBeUndefined()
    expect(
      CreateShiftAssignmentSchema.safeParse({
        employeeId,
        shiftId,
        effectiveFrom: "2026-02-01",
        effectiveTo: "2026-01-01",
      }).success,
    ).toBe(false)
    expect(
      CreateShiftAssignmentSchema.safeParse({
        employeeId,
        shiftId,
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-12-31",
      }).success,
    ).toBe(true)
  })

  it("update shift assignment accepts a partial patch and rejects an empty one", () => {
    expect(
      UpdateShiftAssignmentSchema.parse({ shiftId }).shiftId,
    ).toBe(shiftId)
    expect(UpdateShiftAssignmentSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateShiftAssignmentSchema.parse({ effectiveTo: null }).effectiveTo,
    ).toBeNull()
  })

  it("shift assignment DTO round-trips", () => {
    const dto = {
      id: "77777777-7777-4777-8777-777777777777",
      orgId,
      employeeId,
      shiftId,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(ShiftAssignmentDtoSchema.parse(dto)).toEqual(dto)
  })

  it("clock in requires employee, work date and check-in time, and defaults the source to WEB (D-HR-5)", () => {
    const parsed = ClockInSchema.parse({
      employeeId,
      workDate: "2026-01-15",
      checkInAt: "2026-01-15T08:05:00.000Z",
    })
    expect(parsed.source).toBe("WEB")
    expect("status" in parsed).toBe(false)
    expect(
      ClockInSchema.safeParse({
        employeeId,
        workDate: "15/01/2026",
        checkInAt: "2026-01-15T08:05:00.000Z",
      }).success,
    ).toBe(false)
    expect(
      ClockInSchema.parse({
        employeeId,
        workDate: "2026-01-15",
        checkInAt: "2026-01-15T08:05:00.000Z",
        source: "MOBILE",
      }).source,
    ).toBe("MOBILE")
  })

  it("clock out requires a check-out time", () => {
    expect(
      ClockOutSchema.parse({ checkOutAt: "2026-01-15T16:00:00.000Z" })
        .checkOutAt,
    ).toBe("2026-01-15T16:00:00.000Z")
    expect(ClockOutSchema.safeParse({}).success).toBe(false)
  })

  it("record list query accepts employee, date range, status and source filters", () => {
    const parsed = AttendanceRecordOffsetListQuerySchema.parse({
      employeeId,
      workDateFrom: "2026-01-01",
      workDateTo: "2026-01-31",
      status: "CLOSED",
      source: "WEB",
    })
    expect(parsed.employeeId).toBe(employeeId)
    expect(parsed.workDateFrom).toBe("2026-01-01")
    expect(parsed.source).toBe("WEB")
    expect(
      AttendanceRecordOffsetListQuerySchema.safeParse({ status: "ARCHIVED" })
        .success,
    ).toBe(false)
  })

  it("record DTO round-trips an open record with null computed minutes (SPEC §4 R2)", () => {
    const dto = {
      id: recordId,
      orgId,
      employeeId,
      workDate: "2026-01-15",
      checkInAt: "2026-01-15T08:05:00.000Z",
      checkOutAt: null,
      source: "WEB",
      status: "OPEN",
      shiftId,
      lateMinutes: null,
      earlyMinutes: null,
      workedMinutes: null,
      overtimeMinutes: null,
      createdAt: "2026-01-15T08:05:00.000Z",
      updatedAt: "2026-01-15T08:05:00.000Z",
      deletedAt: null,
    }
    expect(AttendanceRecordDtoSchema.parse(dto)).toEqual(dto)
    expect(
      AttendanceRecordDtoSchema.safeParse({ ...dto, status: "ARCHIVED" })
        .success,
    ).toBe(false)
  })

  it("create correction requires a reason and at least one proposed value (SPEC §4 R3)", () => {
    const parsed = CreateAttendanceCorrectionSchema.parse({
      recordId,
      reason: "Forgot to clock out",
      proposedCheckOutAt: "2026-01-15T16:00:00.000Z",
    })
    expect(parsed.proposedCheckInAt).toBeUndefined()
    expect(
      CreateAttendanceCorrectionSchema.safeParse({
        recordId,
        reason: "Forgot to clock out",
      }).success,
    ).toBe(false)
    expect(
      CreateAttendanceCorrectionSchema.safeParse({ recordId, reason: "   " })
        .success,
    ).toBe(false)
  })

  it("decide correction accepts APPROVED / REJECTED only, with an optional note", () => {
    expect(
      DecideAttendanceCorrectionSchema.parse({ decision: "APPROVED" })
        .decision,
    ).toBe("APPROVED")
    expect(
      DecideAttendanceCorrectionSchema.parse({
        decision: "REJECTED",
        note: "No proof attached",
      }).note,
    ).toBe("No proof attached")
    expect(
      DecideAttendanceCorrectionSchema.safeParse({ decision: "PENDING" })
        .success,
    ).toBe(false)
  })

  it("correction DTO round-trips a pending correction", () => {
    const dto = {
      id: "88888888-8888-4888-8888-888888888888",
      orgId,
      recordId,
      requestedBy: employeeId,
      reason: "Forgot to clock out",
      proposedCheckInAt: null,
      proposedCheckOutAt: "2026-01-15T16:00:00.000Z",
      proposedWorkDate: null,
      status: "PENDING",
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(AttendanceCorrectionDtoSchema.parse(dto)).toEqual(dto)
  })

  it("create holiday calendar accepts a whole-organization calendar and a branch calendar", () => {
    const orgWide = CreateHolidayCalendarSchema.parse({
      code: "EG-2026",
      nameEn: "Egypt 2026",
      nameAr: "مصر 2026",
    })
    expect(orgWide.branchId).toBeUndefined()
    expect(
      CreateHolidayCalendarSchema.parse({
        code: "CAIRO-2026",
        nameEn: "Cairo 2026",
        nameAr: "القاهرة 2026",
        branchId: "55555555-5555-4555-8555-555555555555",
      }).branchId,
    ).toBe("55555555-5555-4555-8555-555555555555")
  })

  it("update holiday calendar accepts a partial patch and rejects an empty one", () => {
    expect(
      UpdateHolidayCalendarSchema.parse({ branchId: null }).branchId,
    ).toBeNull()
    expect(UpdateHolidayCalendarSchema.safeParse({}).success).toBe(false)
  })

  it("create holiday requires calendar, date, names and the paid flag", () => {
    const parsed = CreateHolidaySchema.parse({
      calendarId,
      date: "2026-01-07",
      nameEn: "Coptic Christmas",
      nameAr: "عيد الميلاد المجيد",
      paid: true,
    })
    expect(parsed.paid).toBe(true)
    expect(
      CreateHolidaySchema.safeParse({
        calendarId,
        date: "2026-13-01",
        nameEn: "Bad",
        nameAr: "خطأ",
        paid: true,
      }).success,
    ).toBe(false)
  })

  it("holiday DTO round-trips", () => {
    const dto = {
      id: "99999999-9999-4999-8999-999999999999",
      orgId,
      calendarId,
      date: "2026-01-07",
      nameEn: "Coptic Christmas",
      nameAr: "عيد الميلاد المجيد",
      paid: true,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(HolidayDtoSchema.parse(dto)).toEqual(dto)
  })

  it("create overtime rule takes rates and caps as data, never constants (SPEC §4 R4, H9)", () => {
    const parsed = CreateOvertimeRuleSchema.parse({
      dayType: "HOLIDAY",
      multiplier: 2,
      dailyCapMinutes: 240,
      monthlyCapMinutes: null,
      effectiveFrom: "2026-01-01",
    })
    expect(parsed.multiplier).toBe(2)
    expect(parsed.monthlyCapMinutes).toBeNull()
    expect(
      CreateOvertimeRuleSchema.safeParse({
        dayType: "HOLIDAY",
        multiplier: 0,
        effectiveFrom: "2026-01-01",
      }).success,
    ).toBe(false)
    expect(
      CreateOvertimeRuleSchema.safeParse({
        dayType: "WORKDAY",
        multiplier: 1.5,
        effectiveFrom: "2026-02-01",
        effectiveTo: "2026-01-01",
      }).success,
    ).toBe(false)
  })

  it("update overtime rule accepts a partial patch and rejects an empty one", () => {
    expect(UpdateOvertimeRuleSchema.parse({ multiplier: 1.5 }).multiplier).toBe(
      1.5,
    )
    expect(UpdateOvertimeRuleSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateOvertimeRuleSchema.parse({ dailyCapMinutes: null })
        .dailyCapMinutes,
    ).toBeNull()
  })

  it("overtime rule DTO round-trips", () => {
    const dto = {
      id: "10101010-1010-4101-8101-101010101010",
      orgId,
      dayType: "HOLIDAY",
      multiplier: 2,
      dailyCapMinutes: 240,
      monthlyCapMinutes: null,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      createdAt: "2026-01-15T10:00:00.000Z",
      updatedAt: "2026-01-15T10:00:00.000Z",
      deletedAt: null,
    }
    expect(OvertimeRuleDtoSchema.parse(dto)).toEqual(dto)
    expect(
      OvertimeRuleDtoSchema.safeParse({ ...dto, dayType: "WEEKEND" }).success,
    ).toBe(false)
  })
})
