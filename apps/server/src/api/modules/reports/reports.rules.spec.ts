import { describe, expect, it } from "vitest"
import {
  basisPoints,
  checkPeriod,
  deriveAbsence,
  groupLeaveLiability,
  isCapturableMonth,
  normalizePagination,
  toCsv,
  turnoverFigures,
} from "./reports.rules.js"

/**
 * Pure-rule specs (HR 14, #476). Written with the server core;
 * executed by CI, not by the staging verification script.
 */
describe("reports rules", () => {
  it("basis points are exact, half-up, null on zero denominator (D-REP-9)", () => {
    expect(basisPoints(1, 4)).toBe(2500)
    expect(basisPoints(1, 3)).toBe(3333)
    expect(basisPoints(2, 3)).toBe(6667)
    expect(basisPoints(0, 5)).toBe(0)
    expect(basisPoints(3, 0)).toBeNull()
  })

  it("turnover denominator travels as opening + closing half-units", () => {
    expect(
      turnoverFigures({
        terminations: 2,
        openingHeadcount: 9,
        closingHeadcount: 11,
      })
    ).toEqual({
      terminations: 2,
      openingHeadcount: 9,
      closingHeadcount: 11,
      numerator: 2,
      denominatorHalfUnits: 20,
      basisPoints: 2000,
    })
    expect(
      turnoverFigures({
        terminations: 0,
        openingHeadcount: 0,
        closingHeadcount: 0,
      }).basisPoints
    ).toBeNull()
  })

  it("period bounds: 366 days, absence 92 (D-REP-16)", () => {
    expect(checkPeriod("headcount", "2026-01-01", "2026-12-31")).toEqual({
      ok: true,
    })
    expect(checkPeriod("headcount", "2026-01-01", "2027-01-02")).toEqual({
      ok: false,
      reason: "too_long",
    })
    expect(checkPeriod("absence", "2026-01-01", "2026-04-02")).toEqual({
      ok: true,
    })
    expect(checkPeriod("absence", "2026-01-01", "2026-04-03")).toEqual({
      ok: false,
      reason: "too_long",
    })
    expect(checkPeriod("absence", "2026-04-03", "2026-01-01")).toEqual({
      ok: false,
      reason: "invalid",
    })
  })

  it("pagination clamps to page >= 1 and pageSize <= 100", () => {
    expect(normalizePagination({ page: 0, pageSize: 500 })).toEqual({
      page: 1,
      pageSize: 100,
    })
    expect(normalizePagination({})).toEqual({ page: 1, pageSize: 20 })
  })

  it("absence derivation follows D-REP-10 exactly", () => {
    // 2026-06-01 is a Monday. Shift works Mon-Fri (off Sat/Sun).
    // Wed 2026-06-03 is an active-calendar holiday.
    const derived = deriveAbsence({
      from: "2026-06-01",
      to: "2026-06-07",
      assignments: [
        {
          employeeId: "employee-1",
          departmentId: "department-1",
          branchId: "branch-1",
          status: "ACTIVE",
          hireDate: "2025-01-01",
          terminationDate: null,
          weeklyOffDays: [0, 6],
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
      ],
      records: [
        // Monday attended, late.
        { employeeId: "employee-1", workDate: "2026-06-01", lateMinutes: 12 },
        // Saturday record on a non-expected day: lateness still counts.
        { employeeId: "employee-1", workDate: "2026-06-06", lateMinutes: 5 },
      ],
      holidayDates: ["2026-06-03"],
      approvedLeave: [
        { employeeId: "employee-1", startDate: "2026-06-04", endDate: "2026-06-04" },
      ],
    })
    // Expected Mon, Tue, Thu, Fri (Wed holiday, weekend off).
    expect(derived.summary.expectedEmployeeDays).toBe(4)
    expect(derived.summary.attendedDays).toBe(1)
    expect(derived.summary.approvedLeaveDays).toBe(1)
    // Tue and Fri: no record, no approved leave.
    expect(derived.summary.absentDays).toBe(2)
    expect(derived.summary.lateCount).toBe(2)
    expect(derived.summary.lateMinutes).toBe(17)
    expect(derived.summary.absenceBasisPoints).toBe(5000)
    expect(derived.rows).toHaveLength(1)
    expect(derived.rows[0]?.departmentId).toBe("department-1")
  })

  it("absence: hire/termination bounds and DRAFT are never expected", () => {
    const derived = deriveAbsence({
      from: "2026-06-01",
      to: "2026-06-05",
      assignments: [
        {
          employeeId: "employee-1",
          departmentId: null,
          branchId: null,
          status: "TERMINATED",
          hireDate: "2026-06-02",
          terminationDate: "2026-06-04",
          weeklyOffDays: [],
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
        {
          employeeId: "employee-2",
          departmentId: null,
          branchId: null,
          status: "DRAFT",
          hireDate: null,
          terminationDate: null,
          weeklyOffDays: [],
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
        },
      ],
      records: [],
      holidayDates: [],
      approvedLeave: [],
    })
    // Only Tue 2026-06-02 and Wed 2026-06-03 are expected.
    expect(derived.summary.expectedEmployeeDays).toBe(2)
    expect(derived.summary.absentDays).toBe(2)
  })

  it("leave liability keeps positive balances only, grouped (D-REP-11)", () => {
    const grouped = groupLeaveLiability([
      {
        employeeId: "employee-1",
        departmentId: "department-1",
        leaveTypeId: "type-1",
        leaveTypeNameEn: "Annual",
        leaveTypeNameAr: null,
        balanceHalfUnits: 21,
      },
      {
        employeeId: "employee-2",
        departmentId: "department-1",
        leaveTypeId: "type-1",
        leaveTypeNameEn: "Annual",
        leaveTypeNameAr: null,
        balanceHalfUnits: -4,
      },
      {
        employeeId: "employee-2",
        departmentId: "department-1",
        leaveTypeId: "type-2",
        leaveTypeNameEn: "Sick",
        leaveTypeNameAr: null,
        balanceHalfUnits: 0,
      },
    ])
    expect(grouped.rows).toEqual([
      {
        leaveTypeId: "type-1",
        leaveTypeNameEn: "Annual",
        leaveTypeNameAr: null,
        departmentId: "department-1",
        employeeCount: 1,
        balanceHalfUnits: 21,
      },
    ])
    expect(grouped.employeeCount).toBe(1)
    expect(grouped.totalHalfUnits).toBe(21)
  })

  it("capture month must be a current or past month start (D-REP-2)", () => {
    expect(isCapturableMonth("2026-06-01", "2026-06-15")).toBe(true)
    expect(isCapturableMonth("2026-05-01", "2026-06-15")).toBe(true)
    expect(isCapturableMonth("2026-07-01", "2026-06-15")).toBe(false)
    expect(isCapturableMonth("2026-06-02", "2026-06-15")).toBe(false)
  })

  it("CSV escapes commas, quotes and newlines (D-REP-15)", () => {
    expect(
      toCsv(
        ["department", "count"],
        [
          ['Ops, "North"', 3],
          [null, 0],
        ]
      )
    ).toBe('department,count\r\n"Ops, ""North""",3\r\n,0\r\n')
  })
})
