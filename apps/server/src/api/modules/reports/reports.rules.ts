import {
  HEADCOUNT_COUNTED_STATUSES,
  REPORT_ABSENCE_MAX_PERIOD_DAYS,
  REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT,
  REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
  REPORT_CERTIFICATES_WITHIN_DAYS_MIN,
  REPORT_DEFAULT_PAGE,
  REPORT_DEFAULT_PAGE_SIZE,
  REPORT_MAX_PAGE_SIZE,
  REPORT_MAX_PERIOD_DAYS,
  type ReportKey,
} from "@avuny/contracts/reports"
import type {
  AbsenceAssignmentInput,
  AbsenceRecordInput,
  ApprovedLeaveInput,
  LeaveBalanceInput,
} from "./reports.types.js"

/**
 * Pure, unit-testable report derivations; no I/O (training.rules.ts
 * pattern). Dates are ISO calendar dates ("YYYY-MM-DD") in the
 * organization time zone: the service resolves "today" through
 * `dateInTimeZone` and every comparison below is chronological for
 * ISO dates. Counts are exact integers, leave days are exact
 * half-units, rates are exact basis points (null on a zero
 * denominator, never a fabricated zero percent). No money anywhere
 * in v1 (D-REP-11/16) and no statutory figure is defined here.
 */

/* ---------- calendar dates in the organization time zone ---------- */

/** The calendar date of an instant in an IANA time zone (Intl parts). */
export function dateInTimeZone(now: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now)
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? ""
    return `${get("year")}-${get("month")}-${get("day")}`
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** True for a real YYYY-MM-DD calendar date. */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** Add whole days to an ISO date; UTC arithmetic, DST-free. */
export function addDaysToDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Inclusive day count of [from, to]; negative when from > to. */
export function periodDays(from: string, to: string): number {
  const ms =
    Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)
  return Math.round(ms / 86_400_000) + 1
}

/** Weekday number for a YYYY-MM-DD date (0 = Sunday ... 6 = Saturday). */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** First day of the month containing an ISO date. */
export function monthStartOf(date: string): string {
  return `${date.slice(0, 7)}-01`
}

/** Last day of the month containing an ISO date. */
export function monthEndOf(date: string): string {
  const [year, month] = date.split("-").map(Number) as [number, number]
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${date.slice(0, 7)}-${String(last).padStart(2, "0")}`
}

export function isMonthStart(date: string): boolean {
  return isIsoDate(date) && date.endsWith("-01")
}

export function isMonthEnd(date: string): boolean {
  return isIsoDate(date) && date === monthEndOf(date)
}

/* ---------- period bounds (D-REP-16, SPEC R5) ---------- */

export type PeriodCheck =
  | { ok: true }
  | { ok: false; reason: "invalid" | "too_long" }

/**
 * A bounded period: both dates real, from <= to, and at most 366
 * inclusive days (absence 92, D-REP-10/16).
 */
export function checkPeriod(
  reportKey: ReportKey,
  from: string,
  to: string
): PeriodCheck {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) {
    return { ok: false, reason: "invalid" }
  }
  const max =
    reportKey === "absence"
      ? REPORT_ABSENCE_MAX_PERIOD_DAYS
      : REPORT_MAX_PERIOD_DAYS
  if (periodDays(from, to) > max) return { ok: false, reason: "too_long" }
  return { ok: true }
}

/** Defensive pagination: page >= 1, page size clamped to [1, 100]. */
export function normalizePagination(query: {
  page?: number
  pageSize?: number
}): { page: number; pageSize: number } {
  const page =
    query.page !== undefined && Number.isFinite(query.page)
      ? Math.max(1, Math.trunc(query.page))
      : REPORT_DEFAULT_PAGE
  const pageSize =
    query.pageSize !== undefined && Number.isFinite(query.pageSize)
      ? Math.min(
          REPORT_MAX_PAGE_SIZE,
          Math.max(1, Math.trunc(query.pageSize))
        )
      : REPORT_DEFAULT_PAGE_SIZE
  return { page, pageSize }
}

export function pageOf<T>(
  rows: readonly T[],
  pagination: { page: number; pageSize: number }
): { rows: T[]; total: number } {
  const start = (pagination.page - 1) * pagination.pageSize
  return {
    rows: rows.slice(start, start + pagination.pageSize),
    total: rows.length,
  }
}

/** Certificates expiry window, clamped to the contracts bounds. */
export function normalizeWithinDays(withinDays: number | undefined): number {
  if (withinDays === undefined || !Number.isFinite(withinDays)) {
    return REPORT_CERTIFICATES_WITHIN_DAYS_DEFAULT
  }
  return Math.min(
    REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
    Math.max(REPORT_CERTIFICATES_WITHIN_DAYS_MIN, Math.trunc(withinDays))
  )
}

/* ---------- exact rates ---------- */

/**
 * Basis points (10000 = 100%) for numerator / denominator, rounded
 * half-up with integer arithmetic; null when the denominator is
 * zero (D-REP-9: never a fabricated zero percent).
 */
export function basisPoints(
  numerator: number,
  denominator: number
): number | null {
  if (denominator <= 0) return null
  const scaled = numerator * 10_000
  const quotient = Math.floor(scaled / denominator)
  const remainder = scaled - quotient * denominator
  return remainder * 2 >= denominator ? quotient + 1 : quotient
}

/**
 * Turnover figures (D-REP-9): terminations over the average of
 * opening/closing counted headcount. The average can be a half, so
 * the exact denominator travels as opening + closing half-units and
 * the rate is terminations * 2 / (opening + closing).
 */
export function turnoverFigures(input: {
  terminations: number
  openingHeadcount: number
  closingHeadcount: number
}): {
  terminations: number
  openingHeadcount: number
  closingHeadcount: number
  numerator: number
  denominatorHalfUnits: number
  basisPoints: number | null
} {
  const denominatorHalfUnits =
    input.openingHeadcount + input.closingHeadcount
  return {
    terminations: input.terminations,
    openingHeadcount: input.openingHeadcount,
    closingHeadcount: input.closingHeadcount,
    numerator: input.terminations,
    denominatorHalfUnits,
    basisPoints: basisPoints(input.terminations * 2, denominatorHalfUnits),
  }
}

/* ---------- absence derivation (D-REP-10) ---------- */

export interface AbsenceFigures {
  expectedEmployeeDays: number
  attendedDays: number
  absentDays: number
  approvedLeaveDays: number
  lateCount: number
  lateMinutes: number
  absenceNumerator: number
  absenceDenominator: number
  absenceBasisPoints: number | null
}

export interface AbsenceDepartmentFigures extends AbsenceFigures {
  departmentId: string | null
}

const emptyAbsence = (): Omit<
  AbsenceFigures,
  "absenceNumerator" | "absenceDenominator" | "absenceBasisPoints"
> => ({
  expectedEmployeeDays: 0,
  attendedDays: 0,
  absentDays: 0,
  approvedLeaveDays: 0,
  lateCount: 0,
  lateMinutes: 0,
})

const finishAbsence = (
  figures: ReturnType<typeof emptyAbsence>
): AbsenceFigures => ({
  ...figures,
  absenceNumerator: figures.absentDays,
  absenceDenominator: figures.expectedEmployeeDays,
  absenceBasisPoints: basisPoints(
    figures.absentDays,
    figures.expectedEmployeeDays
  ),
})

/**
 * Absence/lateness exactly as D-REP-10 defines it:
 * - expected employee-days come from shift assignments in force on
 *   shift working days (not a weekly-off day), excluding
 *   active-calendar holidays; a day before hire or on/after the
 *   termination date is never expected, and DRAFT employees are
 *   never expected;
 * - a day with an attendance record is attended (a record wins over
 *   approved leave covering the same day);
 * - otherwise a day covered by approved leave is an approved-leave
 *   day, reported separately (a half-day approval still covers the
 *   day, so it is never absent);
 * - otherwise the day is absent (no record and no approved leave).
 * So expected = attended + approvedLeave + absent, exactly.
 * Lateness aggregates every record in the period with
 * late_minutes > 0, including a record on a non-expected day.
 * When assignments overlap, the latest effective_from wins for a
 * day (the attendance findAssignmentInForce rule).
 */
export function deriveAbsence(input: {
  from: string
  to: string
  assignments: readonly AbsenceAssignmentInput[]
  records: readonly AbsenceRecordInput[]
  holidayDates: readonly string[]
  approvedLeave: readonly ApprovedLeaveInput[]
}): { summary: AbsenceFigures; rows: AbsenceDepartmentFigures[] } {
  const holidays = new Set(input.holidayDates)
  const recordDays = new Set(
    input.records.map((r) => `${r.employeeId}:${r.workDate}`)
  )
  const leaveRanges = new Map<string, ApprovedLeaveInput[]>()
  for (const leave of input.approvedLeave) {
    const list = leaveRanges.get(leave.employeeId) ?? []
    list.push(leave)
    leaveRanges.set(leave.employeeId, list)
  }
  const onApprovedLeave = (employeeId: string, date: string): boolean =>
    (leaveRanges.get(employeeId) ?? []).some(
      (leave) => leave.startDate <= date && date <= leave.endDate
    )

  // The assignment in force per employee per day: latest
  // effective_from covering the day wins.
  const byEmployee = new Map<string, AbsenceAssignmentInput[]>()
  for (const assignment of input.assignments) {
    const list = byEmployee.get(assignment.employeeId) ?? []
    list.push(assignment)
    byEmployee.set(assignment.employeeId, list)
  }

  const departments = new Map<string, ReturnType<typeof emptyAbsence>>()
  const departmentOf = new Map<string, string | null>()
  const bucket = (departmentId: string | null) => {
    const key = departmentId ?? ""
    let figures = departments.get(key)
    if (!figures) {
      figures = emptyAbsence()
      departments.set(key, figures)
    }
    return figures
  }

  for (const [employeeId, assignments] of byEmployee) {
    const sorted = [...assignments].sort((a, b) =>
      a.effectiveFrom < b.effectiveFrom ? 1 : -1
    )
    departmentOf.set(employeeId, sorted[0]?.departmentId ?? null)
    for (
      let date = input.from;
      date <= input.to;
      date = addDaysToDate(date, 1)
    ) {
      const assignment = sorted.find(
        (a) =>
          a.effectiveFrom <= date &&
          (a.effectiveTo === null || date <= a.effectiveTo)
      )
      if (!assignment) continue
      if (assignment.status === "DRAFT") continue
      if (assignment.hireDate !== null && date < assignment.hireDate) continue
      if (
        assignment.terminationDate !== null &&
        date >= assignment.terminationDate
      ) {
        continue
      }
      if (assignment.weeklyOffDays.includes(weekdayOf(date))) continue
      if (holidays.has(date)) continue
      const figures = bucket(assignment.departmentId)
      figures.expectedEmployeeDays += 1
      if (recordDays.has(`${employeeId}:${date}`)) {
        figures.attendedDays += 1
      } else if (onApprovedLeave(employeeId, date)) {
        figures.approvedLeaveDays += 1
      } else {
        figures.absentDays += 1
      }
    }
  }

  // Lateness: every record in the period with late_minutes > 0,
  // grouped by the employee's department (from their assignment
  // inputs; an employee with no assignment input has no department
  // bucket here and their late record is not counted — the port
  // returns assignments for the same filtered employee set).
  for (const record of input.records) {
    if (record.lateMinutes <= 0) continue
    if (!departmentOf.has(record.employeeId)) continue
    const figures = bucket(departmentOf.get(record.employeeId) ?? null)
    figures.lateCount += 1
    figures.lateMinutes += record.lateMinutes
  }

  const rows = [...departments.entries()]
    .map(([key, figures]) => ({
      departmentId: key === "" ? null : key,
      ...finishAbsence(figures),
    }))
    .sort((a, b) =>
      (a.departmentId ?? "") < (b.departmentId ?? "") ? -1 : 1
    )
  const total = emptyAbsence()
  for (const figures of departments.values()) {
    total.expectedEmployeeDays += figures.expectedEmployeeDays
    total.attendedDays += figures.attendedDays
    total.absentDays += figures.absentDays
    total.approvedLeaveDays += figures.approvedLeaveDays
    total.lateCount += figures.lateCount
    total.lateMinutes += figures.lateMinutes
  }
  return { summary: finishAbsence(total), rows }
}

/* ---------- leave liability grouping (D-REP-11) ---------- */

export interface LeaveLiabilityGroup {
  leaveTypeId: string
  leaveTypeNameEn: string | null
  leaveTypeNameAr: string | null
  departmentId: string | null
  employeeCount: number
  balanceHalfUnits: number
}

/**
 * Positive balances only, grouped by leave type and department, in
 * exact half-units. Zero and negative balances are not a liability
 * and never offset another employee's positive balance. No money
 * conversion and no journal (D-HR-26).
 */
export function groupLeaveLiability(
  balances: readonly LeaveBalanceInput[]
): {
  rows: LeaveLiabilityGroup[]
  employeeCount: number
  totalHalfUnits: number
} {
  const groups = new Map<string, LeaveLiabilityGroup>()
  const employees = new Set<string>()
  let totalHalfUnits = 0
  for (const balance of balances) {
    if (balance.balanceHalfUnits <= 0) continue
    employees.add(balance.employeeId)
    totalHalfUnits += balance.balanceHalfUnits
    const key = `${balance.leaveTypeId}:${balance.departmentId ?? ""}`
    let group = groups.get(key)
    if (!group) {
      group = {
        leaveTypeId: balance.leaveTypeId,
        leaveTypeNameEn: balance.leaveTypeNameEn,
        leaveTypeNameAr: balance.leaveTypeNameAr,
        departmentId: balance.departmentId,
        employeeCount: 0,
        balanceHalfUnits: 0,
      }
      groups.set(key, group)
    }
    group.employeeCount += 1
    group.balanceHalfUnits += balance.balanceHalfUnits
  }
  const rows = [...groups.values()].sort((a, b) => {
    const byType = (a.leaveTypeNameEn ?? a.leaveTypeId).localeCompare(
      b.leaveTypeNameEn ?? b.leaveTypeId
    )
    if (byType !== 0) return byType
    return (a.departmentId ?? "") < (b.departmentId ?? "") ? -1 : 1
  })
  return { rows, employeeCount: employees.size, totalHalfUnits }
}

/* ---------- snapshot capture month (D-REP-2) ---------- */

/**
 * A capture month is a month start (YYYY-MM-01) in the organization
 * time zone, current or past — never a future month.
 */
export function isCapturableMonth(month: string, today: string): boolean {
  return isMonthStart(month) && month <= monthStartOf(today)
}

/** Counted headcount statuses as a plain list (D-REP-8). */
export const countedStatuses = (): readonly string[] => [
  ...HEADCOUNT_COUNTED_STATUSES,
]

/* ---------- CSV export (D-REP-15) ---------- */

const csvCell = (value: string | number | null): string => {
  if (value === null) return ""
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** RFC 4180 CSV: header row plus one line per row, CRLF endings. */
export function toCsv(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null)[])[]
): string {
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ]
  return `${lines.join("\r\n")}\r\n`
}

export const reportsRules = {
  dateInTimeZone,
  isIsoDate,
  addDaysToDate,
  periodDays,
  weekdayOf,
  monthStartOf,
  monthEndOf,
  isMonthStart,
  isMonthEnd,
  checkPeriod,
  normalizePagination,
  pageOf,
  normalizeWithinDays,
  basisPoints,
  turnoverFigures,
  deriveAbsence,
  groupLeaveLiability,
  isCapturableMonth,
  countedStatuses,
  toCsv,
}
