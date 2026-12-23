import type { AttendanceRecordDto } from "../types.js"

/**
 * Pure date / minute helpers for the attendance UI. Nothing here knows
 * the API, i18n or navigation. Work dates are `YYYY-MM-DD` business
 * days in the organization time zone (H3); the web only ever formats
 * or compares those strings, it never derives a work date from an
 * instant on its own.
 */

/** `YYYY-MM-DD` for a local date (never `toISOString`, which is UTC). */
export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** Today's local date as `YYYY-MM-DD` (the clock-in default). */
export function todayIsoDate(now: Date = new Date()): string {
  return toIsoDate(now)
}

/** Current local time as `HH:mm` (the clock-in/out default). */
export function nowTimeOfDay(now: Date = new Date()): string {
  const hours = String(now.getHours()).padStart(2, "0")
  const minutes = String(now.getMinutes()).padStart(2, "0")
  return `${hours}:${minutes}`
}

/**
 * A work date plus a `HH:mm` time as an ISO datetime string in local
 * time. The server stores the instant; the work date itself is sent
 * separately, so the organization time zone still decides the work
 * date (R1).
 */
export function workDateTimeToIso(workDate: string, timeOfDay: string): string {
  const [hours, minutes] = timeOfDay.split(":")
  const date = new Date(
    Number(workDate.slice(0, 4)),
    Number(workDate.slice(5, 7)) - 1,
    Number(workDate.slice(8, 10)),
    Number(hours),
    Number(minutes),
    0,
    0
  )
  return date.toISOString()
}

/** `HH:mm` part of an ISO datetime, in local time. */
export function isoToTimeOfDay(iso: string): string {
  const date = new Date(iso)
  return nowTimeOfDay(date)
}

/** Language-neutral minute display: 90 → "1h 30m", 45 → "45m". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes == null) return "—"
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0
    ? `${hours}h`
    : `${hours}h ${String(rest).padStart(2, "0")}m`
}

/** `YYYY-MM` key for a timesheet month. */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`
}

/** The first day of a month as `YYYY-MM-DD`. */
export function monthStart(year: number, month: number): string {
  return `${monthKey(year, month)}-01`
}

/** The last day of a month as `YYYY-MM-DD`. */
export function monthEnd(year: number, month: number): string {
  const last = new Date(year, month, 0).getDate()
  return `${monthKey(year, month)}-${String(last).padStart(2, "0")}`
}

/** Every date of a month as `YYYY-MM-DD`, in order. */
export function monthDates(year: number, month: number): string[] {
  const count = new Date(year, month, 0).getDate()
  const days: string[] = []
  for (let day = 1; day <= count; day += 1) {
    days.push(`${monthKey(year, month)}-${String(day).padStart(2, "0")}`)
  }
  return days
}

/** Weekday number (0 = Sunday) of a `YYYY-MM-DD` date. */
export function weekdayOf(date: string): number {
  return new Date(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10))
  ).getDay()
}

/** The month before / after a `YYYY-MM` key. */
export function shiftMonth(key: string, delta: -1 | 1): string {
  const year = Number(key.slice(0, 4))
  const month = Number(key.slice(5, 7)) + delta
  const date = new Date(year, month - 1, 1)
  return monthKey(date.getFullYear(), date.getMonth() + 1)
}

/** Group records by employee, each list sorted by work date. */
export function groupRecordsByEmployee(
  records: readonly AttendanceRecordDto[]
): Map<string, AttendanceRecordDto[]> {
  const byEmployee = new Map<string, AttendanceRecordDto[]>()
  for (const record of records) {
    const list = byEmployee.get(record.employeeId) ?? []
    list.push(record)
    byEmployee.set(record.employeeId, list)
  }
  for (const list of byEmployee.values()) {
    list.sort((a, b) => (a.workDate < b.workDate ? -1 : 1))
  }
  return byEmployee
}

/** Month totals for one employee's records (nulls count as zero). */
export function summarizeMonth(records: readonly AttendanceRecordDto[]): {
  daysPresent: number
  totalWorked: number
  totalOvertime: number
  totalLate: number
} {
  let daysPresent = 0
  let totalWorked = 0
  let totalOvertime = 0
  let totalLate = 0
  for (const record of records) {
    if (record.status === "OPEN") continue
    daysPresent += 1
    totalWorked += record.workedMinutes ?? 0
    totalOvertime += record.overtimeMinutes ?? 0
    totalLate += record.lateMinutes ?? 0
  }
  return { daysPresent, totalWorked, totalOvertime, totalLate }
}
