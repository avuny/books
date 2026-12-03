import type { AttendanceDayType } from "@avuny/contracts/attendance"

/**
 * R6 — the ONE holiday / weekly-off function (attendance SPEC §4).
 *
 * This file is the single home of the shared day-type resolution used by
 * attendance, leave and payroll. Nobody re-implements it: leave (#467)
 * and payroll (#469) import from this module — the declared hard edges
 * already point that way (`hr_leave` dependsOn `hr_attendance`,
 * `hr_payroll` dependsOn `hr_attendance` + `hr_leave`).
 *
 * Placement decision (server phase of #466): the function lives in the
 * attendance server module, not in contracts and not in the DB layer.
 * It takes plain data only — a business-day date string, the shift's
 * weekly-off weekday numbers and the holiday dates for that date — and
 * returns the day type. It never reads a table, a request or a clock,
 * so leave/payroll can call it with their own data without importing
 * the attendance service or repository.
 *
 * A holiday wins over a weekly-off day: a public holiday that falls on
 * a weekly-off day is a HOLIDAY, not a WEEKLY_OFF.
 */
export type HolidayInput = {
  date: string
  paid: boolean
}

export function workDateInTimezone(
  instant: Date | string,
  timeZone: string
): string {
  const date = typeof instant === "string" ? new Date(instant) : instant
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}

/** Weekday number for a YYYY-MM-DD business date (0 = Sunday … 6 = Saturday). */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

export function resolveDayType(input: {
  date: string
  weeklyOffDays: readonly number[]
  holidays: ReadonlyArray<HolidayInput>
}): { dayType: AttendanceDayType; paid: boolean } {
  const holiday = input.holidays.find((h) => h.date === input.date)
  if (holiday) return { dayType: "HOLIDAY", paid: holiday.paid }
  if (input.weeklyOffDays.includes(weekdayOf(input.date))) {
    return { dayType: "WEEKLY_OFF", paid: false }
  }
  return { dayType: "WORKDAY", paid: false }
}

/**
 * Minutes from the start of a business date (00:00 in `timeZone`) to an
 * instant, so a check-in/out can be compared with shift start/end
 * times (HH:mm wall-clock minutes). The result may exceed 1440 when
 * the instant falls on a later wall-clock date (crosses-midnight
 * shifts), and may be negative when it falls before the business date.
 */
export function minutesSinceDateStart(
  instant: Date | string,
  timeZone: string,
  date: string
): number {
  const value = typeof instant === "string" ? new Date(instant) : instant
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value)
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? ""
  const wallDate = `${get("year")}-${get("month")}-${get("day")}`
  const dayDiff = Math.round(
    (Date.parse(`${wallDate}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) /
      86_400_000
  )
  const hour = Number.parseInt(get("hour"), 10)
  const minute = Number.parseInt(get("minute"), 10)
  return dayDiff * 1440 + hour * 60 + minute
}
