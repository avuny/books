import { describe, expect, it } from "vitest"

import {
  formatMinutes,
  groupRecordsByEmployee,
  monthDates,
  monthEnd,
  monthKey,
  monthStart,
  nowTimeOfDay,
  shiftMonth,
  summarizeMonth,
  toIsoDate,
  todayIsoDate,
  weekdayOf,
  workDateTimeToIso,
} from "./attendance-dates"
import type { AttendanceRecordDto } from "../types.js"

function record(overrides: Partial<AttendanceRecordDto>): AttendanceRecordDto {
  return {
    id: "rec-1",
    orgId: "org-1",
    employeeId: "emp-1",
    workDate: "2026-12-01",
    checkInAt: "2026-12-01T07:00:00.000Z",
    checkOutAt: "2026-12-01T15:00:00.000Z",
    source: "WEB",
    status: "CLOSED",
    shiftId: "shift-1",
    lateMinutes: 0,
    earlyMinutes: 0,
    workedMinutes: 450,
    overtimeMinutes: 30,
    createdAt: "2026-12-01T07:00:00.000Z",
    updatedAt: "2026-12-01T15:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

describe("attendance dates", () => {
  it("formats local dates without UTC shifting", () => {
    // 2026-12-02 00:30 local must stay 2026-12-02, never 2026-12-01.
    expect(toIsoDate(new Date(2026, 11, 2, 0, 30))).toBe("2026-12-02")
    expect(todayIsoDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05")
    expect(nowTimeOfDay(new Date(2026, 11, 2, 9, 5))).toBe("09:05")
  })

  it("builds an ISO datetime from a work date and a time", () => {
    const iso = workDateTimeToIso("2026-12-02", "09:05")
    const back = new Date(iso)
    // Timezone-independent: the instant reads back as 09:05 local time.
    expect(back.getFullYear()).toBe(2026)
    expect(back.getMonth()).toBe(11)
    expect(back.getDate()).toBe(2)
    expect(back.getHours()).toBe(9)
    expect(back.getMinutes()).toBe(5)
  })

  it("formats minutes as hours and minutes", () => {
    expect(formatMinutes(null)).toBe("—")
    expect(formatMinutes(0)).toBe("0m")
    expect(formatMinutes(45)).toBe("45m")
    expect(formatMinutes(60)).toBe("1h")
    expect(formatMinutes(90)).toBe("1h 30m")
    expect(formatMinutes(485)).toBe("8h 05m")
  })

  it("lists every day of a month, including February in a leap year", () => {
    expect(monthDates(2026, 2)).toHaveLength(28)
    expect(monthDates(2026, 2)[0]).toBe("2026-02-01")
    expect(monthDates(2026, 2)[27]).toBe("2026-02-28")
    expect(monthDates(2024, 2)).toHaveLength(29)
    expect(monthKey(2026, 1)).toBe("2026-01")
    expect(monthStart(2026, 12)).toBe("2026-12-01")
    expect(monthEnd(2026, 12)).toBe("2026-12-31")
    expect(monthEnd(2026, 2)).toBe("2026-02-28")
  })

  it("shifts months across year boundaries", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01")
    expect(shiftMonth("2026-01", -1)).toBe("2025-12")
    expect(shiftMonth("2026-06", 1)).toBe("2026-07")
  })

  it("reads the weekday of a work date (2026-12-02 is a Wednesday)", () => {
    expect(weekdayOf("2026-12-02")).toBe(3)
    expect(weekdayOf("2026-12-06")).toBe(0)
  })

  it("groups records by employee, sorted by work date", () => {
    const grouped = groupRecordsByEmployee([
      record({ id: "r2", employeeId: "emp-2", workDate: "2026-12-02" }),
      record({ id: "r1", employeeId: "emp-1", workDate: "2026-12-02" }),
      record({ id: "r0", employeeId: "emp-1", workDate: "2026-12-01" }),
    ])
    expect([...grouped.keys()]).toEqual(["emp-2", "emp-1"])
    expect(grouped.get("emp-1")?.map((r) => r.id)).toEqual(["r0", "r1"])
  })

  it("summarizes a month, skipping open records", () => {
    const summary = summarizeMonth([
      record({
        status: "CLOSED",
        workedMinutes: 450,
        overtimeMinutes: 30,
        lateMinutes: 10,
      }),
      record({
        id: "r2",
        status: "CORRECTED",
        workedMinutes: 400,
        overtimeMinutes: 0,
        lateMinutes: 0,
      }),
      record({
        id: "r3",
        status: "OPEN",
        workedMinutes: null,
        overtimeMinutes: null,
        lateMinutes: null,
      }),
    ])
    expect(summary).toEqual({
      daysPresent: 2,
      totalWorked: 850,
      totalOvertime: 30,
      totalLate: 10,
    })
  })
})
