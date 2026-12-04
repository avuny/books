import { describe, expect, it } from "vitest"

import {
  normalizeAttendanceCorrection,
  normalizeAttendanceRecord,
  normalizeHoliday,
  normalizeHolidayCalendar,
  normalizeOvertimeRule,
  normalizeShift,
  normalizeShiftAssignment,
} from "./attendance-api"

const base = {
  id: "rec-1",
  orgId: "org-1",
  createdAt: "2026-12-01T07:00:00.000Z",
  updatedAt: "2026-12-01T15:00:00.000Z",
} as const

describe("attendance-api normalization", () => {
  it("turns missing nullable shift fields into defaults", () => {
    expect(
      normalizeShift({
        ...base,
        id: "shift-1",
        code: "MORN",
        nameEn: "Morning",
        startTime: "08:00",
        endTime: "16:00",
        status: "ACTIVE",
      }),
    ).toEqual({
      id: "shift-1",
      orgId: "org-1",
      code: "MORN",
      nameEn: "Morning",
      nameAr: "",
      startTime: "08:00",
      endTime: "16:00",
      breakMinutes: 0,
      graceMinutes: 0,
      crossesMidnight: false,
      weeklyOffDays: [],
      status: "ACTIVE",
      createdAt: "2026-12-01T07:00:00.000Z",
      updatedAt: "2026-12-01T15:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps present shift values untouched", () => {
    const shift = normalizeShift({
      ...base,
      id: "shift-1",
      code: "NIGHT",
      nameEn: "Night",
      nameAr: "ليلية",
      startTime: "22:00",
      endTime: "06:00",
      breakMinutes: 30,
      graceMinutes: 10,
      crossesMidnight: true,
      weeklyOffDays: [5, 6],
      status: "INACTIVE",
    })
    expect(shift.nameAr).toBe("ليلية")
    expect(shift.crossesMidnight).toBe(true)
    expect(shift.weeklyOffDays).toEqual([5, 6])
    expect(shift.breakMinutes).toBe(30)
  })

  it("normalizes a shift assignment with an open-ended range", () => {
    expect(
      normalizeShiftAssignment({
        ...base,
        id: "asg-1",
        employeeId: "emp-1",
        shiftId: "shift-1",
        effectiveFrom: "2026-12-01",
      }),
    ).toEqual({
      id: "asg-1",
      orgId: "org-1",
      employeeId: "emp-1",
      shiftId: "shift-1",
      effectiveFrom: "2026-12-01",
      effectiveTo: null,
      createdAt: "2026-12-01T07:00:00.000Z",
      updatedAt: "2026-12-01T15:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps computed minutes null while the record is open", () => {
    const record = normalizeAttendanceRecord({
      ...base,
      employeeId: "emp-1",
      workDate: "2026-12-02",
      checkInAt: "2026-12-02T07:00:00.000Z",
      source: "WEB",
      status: "OPEN",
    })
    expect(record.checkOutAt).toBeNull()
    expect(record.shiftId).toBeNull()
    expect(record.lateMinutes).toBeNull()
    expect(record.workedMinutes).toBeNull()
    expect(record.overtimeMinutes).toBeNull()
  })

  it("keeps stored computed minutes on a closed record", () => {
    const record = normalizeAttendanceRecord({
      ...base,
      employeeId: "emp-1",
      workDate: "2026-12-01",
      checkInAt: "2026-12-01T07:00:00.000Z",
      checkOutAt: "2026-12-01T15:30:00.000Z",
      source: "MOBILE",
      status: "CLOSED",
      shiftId: "shift-1",
      lateMinutes: 5,
      earlyMinutes: 0,
      workedMinutes: 480,
      overtimeMinutes: 30,
    })
    expect(record.workedMinutes).toBe(480)
    expect(record.overtimeMinutes).toBe(30)
    expect(record.lateMinutes).toBe(5)
  })

  it("normalizes a pending correction with no decision yet", () => {
    const correction = normalizeAttendanceCorrection({
      ...base,
      id: "cor-1",
      recordId: "rec-1",
      requestedBy: "user-1",
      reason: "Forgot to clock out",
      status: "PENDING",
    })
    expect(correction.proposedCheckInAt).toBeNull()
    expect(correction.proposedCheckOutAt).toBeNull()
    expect(correction.proposedWorkDate).toBeNull()
    expect(correction.decidedBy).toBeNull()
    expect(correction.decidedAt).toBeNull()
    expect(correction.decisionNote).toBeNull()
  })

  it("normalizes a holiday calendar with a null branch (whole organization)", () => {
    expect(
      normalizeHolidayCalendar({
        ...base,
        id: "cal-1",
        code: "NAT",
        nameEn: "National",
        status: "ACTIVE",
      }),
    ).toMatchObject({ branchId: null, nameAr: "" })
  })

  it("normalizes a holiday and an overtime rule", () => {
    const holiday = normalizeHoliday({
      ...base,
      id: "hol-1",
      calendarId: "cal-1",
      date: "2026-06-06",
      nameEn: "Eid",
      paid: true,
    })
    expect(holiday.nameAr).toBe("")
    expect(holiday.paid).toBe(true)

    const rule = normalizeOvertimeRule({
      ...base,
      id: "rule-1",
      dayType: "HOLIDAY",
      multiplier: 2,
      effectiveFrom: "2026-01-01",
    })
    expect(rule.dailyCapMinutes).toBeNull()
    expect(rule.monthlyCapMinutes).toBeNull()
    expect(rule.effectiveTo).toBeNull()
    expect(rule.multiplier).toBe(2)
  })
})
