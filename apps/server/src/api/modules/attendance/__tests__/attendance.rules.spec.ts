import { describe, expect, it } from "vitest"
import {
  computeAttendanceMinutes,
  parseTimeOfDay,
  rangesOverlap,
  validateShiftTimes,
} from "../attendance.rules.js"
import {
  minutesSinceDateStart,
  resolveDayType,
  weekdayOf,
  workDateInTimezone,
} from "../holiday-resolver.js"

const DAY_SHIFT = {
  startTime: "09:00",
  endTime: "17:00",
  breakMinutes: 60,
  graceMinutes: 15,
  crossesMidnight: false,
}

describe("attendance rules", () => {
  it("parses HH:mm to minutes since midnight", () => {
    expect(parseTimeOfDay("09:30")).toBe(570)
    expect(parseTimeOfDay("00:00")).toBe(0)
    expect(parseTimeOfDay("23:59")).toBe(1439)
  })

  it("a shift ending at or before its start crosses midnight", () => {
    expect(validateShiftTimes("22:00", "06:00", true)).toBe(true)
    expect(validateShiftTimes("22:00", "06:00", false)).toBe(false)
    expect(validateShiftTimes("09:00", "17:00", false)).toBe(true)
    // End exactly at start is a midnight-crossing shift too.
    expect(validateShiftTimes("09:00", "09:00", false)).toBe(false)
  })

  it("rangesOverlap: open-ended ranges overlap when they share a day", () => {
    expect(rangesOverlap("2026-01-01", null, "2026-06-01", null)).toBe(true)
    expect(rangesOverlap("2026-01-01", "2026-01-31", "2026-02-01", null)).toBe(
      false
    )
    // Touching on one day overlaps (inclusive dates).
    expect(rangesOverlap("2026-01-01", "2026-01-31", "2026-01-31", null)).toBe(
      true
    )
    expect(rangesOverlap("2026-01-01", "2026-01-31", "2026-02-01", "2026-02-28")).toBe(
      false
    )
  })

  it("AC1: late / early / worked / overtime from the shift in force", () => {
    // In 09:20 (late 5 after the 15-minute grace), out 18:00.
    expect(
      computeAttendanceMinutes({
        checkInAt: new Date("2026-01-05T09:20:00Z"),
        checkOutAt: new Date("2026-01-05T18:00:00Z"),
        workDate: "2026-01-05",
        timeZone: "UTC",
        shift: DAY_SHIFT,
        overtimeRule: { dailyCapMinutes: 120, monthlyCapMinutes: 600 },
        overtimeMinutesThisMonth: 0,
      })
    ).toEqual({
      lateMinutes: 5,
      earlyMinutes: 0,
      workedMinutes: 460,
      overtimeMinutes: 60,
    })
  })

  it("on time and out early: no late, early counts the shortfall", () => {
    expect(
      computeAttendanceMinutes({
        checkInAt: new Date("2026-01-05T08:55:00Z"),
        checkOutAt: new Date("2026-01-05T16:30:00Z"),
        workDate: "2026-01-05",
        timeZone: "UTC",
        shift: DAY_SHIFT,
        overtimeRule: null,
        overtimeMinutesThisMonth: 0,
      })
    ).toEqual({
      lateMinutes: 0,
      earlyMinutes: 30,
      workedMinutes: 395,
      overtimeMinutes: 0,
    })
  })

  it("caps overtime at the daily cap and at what is left of the monthly cap", () => {
    const base = {
      checkInAt: new Date("2026-01-05T09:00:00Z"),
      checkOutAt: new Date("2026-01-05T19:00:00Z"),
      workDate: "2026-01-05",
      timeZone: "UTC",
      shift: DAY_SHIFT,
      overtimeMinutesThisMonth: 0,
    }
    // Raw overtime is 120; the daily cap cuts it to 90.
    expect(
      computeAttendanceMinutes({
        ...base,
        overtimeRule: { dailyCapMinutes: 90, monthlyCapMinutes: null },
      }).overtimeMinutes
    ).toBe(90)
    // The monthly cap leaves only 45 minutes.
    expect(
      computeAttendanceMinutes({
        ...base,
        overtimeRule: { dailyCapMinutes: null, monthlyCapMinutes: 600 },
        overtimeMinutesThisMonth: 555,
      }).overtimeMinutes
    ).toBe(45)
    // A spent monthly cap means no overtime at all.
    expect(
      computeAttendanceMinutes({
        ...base,
        overtimeRule: { dailyCapMinutes: null, monthlyCapMinutes: 600 },
        overtimeMinutesThisMonth: 600,
      }).overtimeMinutes
    ).toBe(0)
  })

  it("without a shift in force, worked is the elapsed minutes and overtime is 0", () => {
    expect(
      computeAttendanceMinutes({
        checkInAt: new Date("2026-01-05T09:00:00Z"),
        checkOutAt: new Date("2026-01-05T17:00:00Z"),
        workDate: "2026-01-05",
        timeZone: "UTC",
        shift: null,
        overtimeRule: { dailyCapMinutes: 120, monthlyCapMinutes: 600 },
        overtimeMinutesThisMonth: 0,
      })
    ).toEqual({
      lateMinutes: 0,
      earlyMinutes: 0,
      workedMinutes: 480,
      overtimeMinutes: 0,
    })
  })

  it("a midnight-crossing shift counts the end as the next day", () => {
    expect(
      computeAttendanceMinutes({
        checkInAt: new Date("2026-01-05T22:10:00Z"),
        checkOutAt: new Date("2026-01-06T06:30:00Z"),
        workDate: "2026-01-05",
        timeZone: "UTC",
        shift: {
          startTime: "22:00",
          endTime: "06:00",
          breakMinutes: 30,
          graceMinutes: 10,
          crossesMidnight: true,
        },
        overtimeRule: null,
        overtimeMinutesThisMonth: 0,
      })
    ).toEqual({
      lateMinutes: 0,
      earlyMinutes: 0,
      workedMinutes: 470,
      overtimeMinutes: 30,
    })
  })
})

describe("holiday resolver (R6)", () => {
  it("AC2: workDateInTimezone derives the business date in the org time zone", () => {
    expect(workDateInTimezone("2026-01-05T23:30:00Z", "Africa/Cairo")).toBe(
      "2026-01-06"
    )
    expect(workDateInTimezone("2026-01-05T23:30:00Z", "UTC")).toBe("2026-01-05")
    expect(workDateInTimezone("2026-01-05T00:30:00Z", "America/New_York")).toBe(
      "2026-01-04"
    )
  })

  it("weekdayOf: 0 is Sunday", () => {
    // 2026-01-04 is a Sunday, 2026-01-05 a Monday.
    expect(weekdayOf("2026-01-04")).toBe(0)
    expect(weekdayOf("2026-01-05")).toBe(1)
  })

  it("a holiday wins over a weekly-off day", () => {
    expect(
      resolveDayType({
        date: "2026-01-04",
        weeklyOffDays: [0],
        holidays: [{ date: "2026-01-04", paid: true }],
      })
    ).toEqual({ dayType: "HOLIDAY", paid: true })
  })

  it("a weekly-off day with no holiday is WEEKLY_OFF", () => {
    expect(
      resolveDayType({
        date: "2026-01-04",
        weeklyOffDays: [0],
        holidays: [],
      })
    ).toEqual({ dayType: "WEEKLY_OFF", paid: false })
  })

  it("any other day is a WORKDAY", () => {
    expect(
      resolveDayType({
        date: "2026-01-05",
        weeklyOffDays: [5, 6],
        holidays: [{ date: "2026-01-07", paid: true }],
      })
    ).toEqual({ dayType: "WORKDAY", paid: false })
  })

  it("minutesSinceDateStart counts past midnight for a next-day instant", () => {
    expect(
      minutesSinceDateStart("2026-01-06T06:30:00Z", "UTC", "2026-01-05")
    ).toBe(1830)
    expect(
      minutesSinceDateStart("2026-01-05T09:00:00Z", "UTC", "2026-01-05")
    ).toBe(540)
  })
})
