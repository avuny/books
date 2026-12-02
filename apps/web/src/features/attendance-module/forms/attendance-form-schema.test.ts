import { describe, expect, it } from "vitest"

import {
  ClockInFormSchema,
  CreateCorrectionFormSchema,
  CreateOvertimeRuleFormSchema,
  CreateShiftFormSchema,
  DecideCorrectionFormSchema,
  HolidayFormSchema,
  ShiftAssignmentFormSchema,
  UpdateShiftFormSchema,
  getCreateShiftDefaults,
  toCreateShiftInput,
  toUpdateShiftInput,
} from "./attendance-form-schema.js"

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
        .success,
    ).toBe(false)
    expect(
      CreateShiftFormSchema.safeParse({ ...baseShift, weeklyOffDays: "5,5" })
        .success,
    ).toBe(false)
    expect(
      CreateShiftFormSchema.safeParse({ ...baseShift, weeklyOffDays: "7" })
        .success,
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
      }).success,
    ).toBe(true)
    expect(
      ShiftAssignmentFormSchema.safeParse({
        employeeId: "not-a-uuid",
        shiftId: id,
        effectiveFrom: "2026-12-01",
        effectiveTo: "",
      }).success,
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
      }).success,
    ).toBe(true)
    expect(
      ClockInFormSchema.safeParse({
        employeeId: "",
        workDate: "2026-12-02",
        checkInAt: "08:05",
      }).success,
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
      }).success,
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
      DecideCorrectionFormSchema.parse({ decision: "APPROVED", note: "" })
        .note,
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
      }).success,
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
      }).success,
    ).toBe(true)
    expect(
      HolidayFormSchema.safeParse({
        calendarId: "",
        date: "2026-12-25",
        nameEn: "Christmas",
        nameAr: "عيد الميلاد",
        paid: "true",
      }).success,
    ).toBe(false)
  })
})
