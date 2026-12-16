import { describe, expect, it } from "vitest"

import {
  attendanceTranslationsAr,
  attendanceTranslationsEn,
} from "@avuny/contracts/attendance"

import {
  clockInFormSchema,
  clockOutFormSchema,
  createCorrectionFormSchema,
  createHolidayCalendarFormSchema,
  createOvertimeRuleFormSchema,
  createShiftFormSchema,
  decideCorrectionFormSchema,
  getCreateShiftDefaults,
  holidayFormSchema,
  shiftAssignmentFormSchema,
  toCreateShiftInput,
  toUpdateShiftInput,
  updateHolidayCalendarFormSchema,
  updateOvertimeRuleFormSchema,
  updateShiftFormSchema,
  type AttendanceFormValidationStrings,
} from "./attendance-form-schema.js"

/** The locale files are the source of the messages, never literals here. */
const EN: AttendanceFormValidationStrings = attendanceTranslationsEn.validation
const AR: AttendanceFormValidationStrings = attendanceTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL: AttendanceFormValidationStrings = {
  invalidId: "SENTINEL_INVALID_ID",
  invalidDate: "SENTINEL_INVALID_DATE",
  invalidTime: "SENTINEL_INVALID_TIME",
  invalidDatetime: "SENTINEL_INVALID_DATETIME",
  weeklyOffDaysRepeat: "SENTINEL_WEEKLY_OFF_DAYS_REPEAT",
  proposedValueRequired: "SENTINEL_PROPOSED_VALUE_REQUIRED",
  textRequired: "SENTINEL_TEXT_REQUIRED",
  codeTooLong: "SENTINEL_CODE_TOO_LONG",
  nameTooLong: "SENTINEL_NAME_TOO_LONG",
  textTooLong: "SENTINEL_TEXT_TOO_LONG",
  invalidNumber: "SENTINEL_INVALID_NUMBER",
  notInteger: "SENTINEL_NOT_INTEGER",
  numberTooSmall: "SENTINEL_NUMBER_TOO_SMALL",
  minutesTooBig: "SENTINEL_MINUTES_TOO_BIG",
  weekdayTooBig: "SENTINEL_WEEKDAY_TOO_BIG",
  weeklyOffDaysTooMany: "SENTINEL_WEEKLY_OFF_DAYS_TOO_MANY",
  multiplierTooSmall: "SENTINEL_MULTIPLIER_TOO_SMALL",
}

const CreateShiftFormSchema = createShiftFormSchema(EN)
const UpdateShiftFormSchema = updateShiftFormSchema(EN)
const ShiftAssignmentFormSchema = shiftAssignmentFormSchema(EN)
const ClockInFormSchema = clockInFormSchema(EN)
const CreateCorrectionFormSchema = createCorrectionFormSchema(EN)
const DecideCorrectionFormSchema = decideCorrectionFormSchema(EN)
const CreateOvertimeRuleFormSchema = createOvertimeRuleFormSchema(EN)
const HolidayFormSchema = holidayFormSchema(EN)

function messages(result: {
  success: boolean
  error?: { issues: readonly { message: string }[] }
}): string[] {
  return result.success
    ? []
    : (result.error?.issues.map((issue) => issue.message) ?? [])
}

const baseShift = {
  ...getCreateShiftDefaults(),
  code: "DAY",
  nameEn: "Day shift",
  nameAr: "وردية نهارية",
}

describe("CreateShiftFormSchema", () => {
  it("accepts a full shift and defaults the minutes to omitted", () => {
    const parsed = CreateShiftFormSchema.parse(baseShift)
    expect(parsed.breakMinutes).toBeUndefined()
    expect(parsed.graceMinutes).toBeUndefined()
    expect(parsed.crossesMidnight).toBe(false)
    expect(parsed.weeklyOffDays).toEqual([])
  })

  it("parses minutes and weekly off days from text", () => {
    const parsed = CreateShiftFormSchema.parse({
      ...baseShift,
      breakMinutes: "30",
      graceMinutes: "10",
      crossesMidnight: "true",
      weeklyOffDays: "5,6",
    })
    expect(parsed.breakMinutes).toBe(30)
    expect(parsed.graceMinutes).toBe(10)
    expect(parsed.crossesMidnight).toBe(true)
    expect(parsed.weeklyOffDays).toEqual([5, 6])
  })

  it("rejects a bad start time and a repeated off day", () => {
    expect(
      CreateShiftFormSchema.safeParse({ ...baseShift, startTime: "25:00" })
        .success
    ).toBe(false)
    expect(
      CreateShiftFormSchema.safeParse({ ...baseShift, weeklyOffDays: "5,5" })
        .success
    ).toBe(false)
    expect(
      CreateShiftFormSchema.safeParse({ ...baseShift, weeklyOffDays: "7" })
        .success
    ).toBe(false)
  })

  it("strips the status when converting an update payload to create", () => {
    const update = UpdateShiftFormSchema.parse({
      ...baseShift,
      status: "INACTIVE",
    })
    const create = toCreateShiftInput(update)
    expect("status" in create).toBe(false)
    expect(toUpdateShiftInput(update).status).toBe("INACTIVE")
  })
})

describe("ShiftAssignmentFormSchema", () => {
  const id = "0193c2d4-0000-7000-8000-000000000001"
  it("requires uuid links and a start date", () => {
    expect(
      ShiftAssignmentFormSchema.safeParse({
        employeeId: id,
        shiftId: id,
        effectiveFrom: "2026-12-01",
        effectiveTo: "",
      }).success
    ).toBe(true)
    expect(
      ShiftAssignmentFormSchema.safeParse({
        employeeId: "not-a-uuid",
        shiftId: id,
        effectiveFrom: "2026-12-01",
        effectiveTo: "",
      }).success
    ).toBe(false)
  })
})

describe("ClockInFormSchema", () => {
  it("requires an employee, a work date and a time of day", () => {
    expect(
      ClockInFormSchema.safeParse({
        employeeId: "0193c2d4-0000-7000-8000-000000000001",
        workDate: "2026-12-02",
        checkInAt: "08:05",
      }).success
    ).toBe(true)
    expect(
      ClockInFormSchema.safeParse({
        employeeId: "",
        workDate: "2026-12-02",
        checkInAt: "08:05",
      }).success
    ).toBe(false)
  })
})

describe("CreateCorrectionFormSchema", () => {
  it("requires at least one proposed value", () => {
    expect(
      CreateCorrectionFormSchema.safeParse({
        reason: "Forgot to clock out",
        proposedCheckInAt: "",
        proposedCheckOutAt: "",
        proposedWorkDate: "",
      }).success
    ).toBe(false)
    const parsed = CreateCorrectionFormSchema.parse({
      reason: "Forgot to clock out",
      proposedCheckInAt: "",
      proposedCheckOutAt: "2026-12-02T17:00",
      proposedWorkDate: "",
    })
    // The stored value is an ISO datetime for the same local time of day,
    // whatever the runner's time zone is.
    const proposed = new Date(parsed.proposedCheckOutAt as string)
    expect(proposed.getHours()).toBe(17)
    expect(proposed.getMinutes()).toBe(0)
    expect(parsed.proposedCheckInAt).toBeNull()
  })
})

describe("DecideCorrectionFormSchema", () => {
  it("maps a blank note to null", () => {
    expect(
      DecideCorrectionFormSchema.parse({ decision: "APPROVED", note: "" }).note
    ).toBeNull()
  })
})

describe("CreateOvertimeRuleFormSchema", () => {
  it("requires a multiplier above the contract minimum", () => {
    expect(
      CreateOvertimeRuleFormSchema.safeParse({
        dayType: "WORKDAY",
        multiplier: "0",
        dailyCapMinutes: "",
        monthlyCapMinutes: "",
        effectiveFrom: "2026-01-01",
        effectiveTo: "",
      }).success
    ).toBe(false)
    const parsed = CreateOvertimeRuleFormSchema.parse({
      dayType: "HOLIDAY",
      multiplier: "1.5",
      dailyCapMinutes: "120",
      monthlyCapMinutes: "",
      effectiveFrom: "2026-01-01",
      effectiveTo: "",
    })
    expect(parsed.multiplier).toBe(1.5)
    expect(parsed.dailyCapMinutes).toBe(120)
    expect(parsed.monthlyCapMinutes).toBeNull()
  })
})

describe("HolidayFormSchema", () => {
  it("requires a calendar link and a date", () => {
    expect(
      HolidayFormSchema.safeParse({
        calendarId: "0193c2d4-0000-7000-8000-000000000001",
        date: "2026-12-25",
        nameEn: "Christmas",
        nameAr: "عيد الميلاد",
        paid: "true",
      }).success
    ).toBe(true)
    expect(
      HolidayFormSchema.safeParse({
        calendarId: "",
        date: "2026-12-25",
        nameEn: "Christmas",
        nameAr: "عيد الميلاد",
        paid: "true",
      }).success
    ).toBe(false)
  })
})

describe("attendance validation copy (#1176)", () => {
  it("keeps the English wording byte-identical, including zod defaults", () => {
    expect(EN).toEqual({
      invalidId: "Invalid id",
      invalidDate: "Invalid date",
      invalidTime: "Invalid time",
      invalidDatetime: "Invalid ISO datetime",
      weeklyOffDaysRepeat: "Weekly off days must not repeat",
      proposedValueRequired: "Send at least one proposed value",
      textRequired: "Too small: expected string to have >=1 characters",
      codeTooLong: "Too big: expected string to have <=32 characters",
      nameTooLong: "Too big: expected string to have <=150 characters",
      textTooLong: "Too big: expected string to have <=500 characters",
      invalidNumber: "Invalid input: expected number, received NaN",
      notInteger: "Invalid input: expected int, received number",
      numberTooSmall: "Too small: expected number to be >=0",
      minutesTooBig: "Too big: expected number to be <=1440",
      weekdayTooBig: "Too big: expected number to be <=6",
      weeklyOffDaysTooMany: "Too big: expected array to have <=7 items",
      multiplierTooSmall: "Too small: expected number to be >0",
    })
  })

  // One failing input per validation key, across every form factory.
  // The same inputs run against the sentinel, English and Arabic
  // strings: every key must surface, and nothing else may.
  function failureMessages(
    validation: AttendanceFormValidationStrings
  ): string[] {
    const shift = createShiftFormSchema(validation)
    const updateShift = updateShiftFormSchema(validation)
    const assignment = shiftAssignmentFormSchema(validation)
    const clockIn = clockInFormSchema(validation)
    const clockOut = clockOutFormSchema(validation)
    const correction = createCorrectionFormSchema(validation)
    const decide = decideCorrectionFormSchema(validation)
    const calendar = createHolidayCalendarFormSchema(validation)
    const updateCalendar = updateHolidayCalendarFormSchema(validation)
    const holiday = holidayFormSchema(validation)
    const overtime = createOvertimeRuleFormSchema(validation)
    const updateOvertime = updateOvertimeRuleFormSchema(validation)
    const id = "0193c2d4-0000-7000-8000-000000000001"
    const overtimeBase = {
      dayType: "WORKDAY",
      multiplier: "1.5",
      dailyCapMinutes: "",
      monthlyCapMinutes: "",
      effectiveFrom: "2026-01-01",
      effectiveTo: "",
    }
    return [
      // invalidId, invalidDate (required and optional)
      ...messages(
        assignment.safeParse({
          employeeId: "not-a-uuid",
          shiftId: id,
          effectiveFrom: "not-a-date",
          effectiveTo: "2026/01/01",
        })
      ),
      // invalidId (optional uuid), codeTooLong, textRequired, nameTooLong
      ...messages(
        calendar.safeParse({
          code: "x".repeat(33),
          nameEn: "",
          nameAr: "x".repeat(151),
          branchId: "not-a-uuid",
        })
      ),
      ...messages(
        updateCalendar.safeParse({
          code: "",
          nameEn: "Calendar",
          nameAr: "تقويم",
          branchId: "",
          status: "ACTIVE",
        })
      ),
      // invalidTime, weeklyOffDaysRepeat, invalidNumber, notInteger,
      // numberTooSmall, minutesTooBig
      ...messages(
        shift.safeParse({
          ...baseShift,
          startTime: "25:00",
          breakMinutes: "abc",
          graceMinutes: "1.5",
          weeklyOffDays: "5,5",
        })
      ),
      ...messages(
        updateShift.safeParse({
          ...baseShift,
          breakMinutes: "-1",
          graceMinutes: "1441",
          weeklyOffDays: "0,1,2,3,4,5,6,0",
        })
      ),
      // weekdayTooBig
      ...messages(shift.safeParse({ ...baseShift, weeklyOffDays: "7" })),
      // invalidTime (clock in/out), invalidDate (holiday)
      ...messages(
        clockIn.safeParse({
          employeeId: id,
          workDate: "2026-12-02",
          checkInAt: "8am",
        })
      ),
      ...messages(clockOut.safeParse({ checkOutAt: "" })),
      ...messages(
        holiday.safeParse({
          calendarId: id,
          date: "",
          nameEn: "Holiday",
          nameAr: "عطلة",
          paid: "true",
        })
      ),
      // textTooLong, invalidDatetime, proposedValueRequired
      ...messages(
        correction.safeParse({
          reason: "x".repeat(501),
          proposedCheckInAt: "not-a-datetime",
          proposedCheckOutAt: "",
          proposedWorkDate: "",
        })
      ),
      ...messages(
        correction.safeParse({
          reason: "Forgot to clock out",
          proposedCheckInAt: "",
          proposedCheckOutAt: "",
          proposedWorkDate: "",
        })
      ),
      ...messages(
        decide.safeParse({ decision: "APPROVED", note: "x".repeat(501) })
      ),
      // multiplierTooSmall, invalidNumber (blank multiplier), minutesTooBig
      ...messages(overtime.safeParse({ ...overtimeBase, multiplier: "0" })),
      ...messages(
        updateOvertime.safeParse({
          ...overtimeBase,
          multiplier: "",
          dailyCapMinutes: "1441",
          monthlyCapMinutes: "abc",
        })
      ),
    ]
  }

  it("surfaces only the supplied strings across all forms", () => {
    const surfaced = failureMessages(SENTINEL)
    expect(new Set(surfaced)).toEqual(new Set(Object.values(SENTINEL)))
  })

  it("surfaces every English and Arabic message for its failure mode", () => {
    expect(new Set(failureMessages(EN))).toEqual(new Set(Object.values(EN)))
    expect(new Set(failureMessages(AR))).toEqual(new Set(Object.values(AR)))
  })
})
