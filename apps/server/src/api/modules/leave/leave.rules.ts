import {
  resolveDayType,
  type HolidayInput,
} from "../attendance/holiday-resolver.js"

/**
 * Pure leave rules (HR 04, #467). No repository, no clock, no I/O:
 * the service resolves the inputs (shift weekly-off days, holidays)
 * and this file only does the arithmetic, so it is unit-testable
 * without a repository (attendance.rules.ts precedent).
 *
 * Days are INTEGER HALF-DAY UNITS everywhere in this module
 * (contracts: LEAVE_HALF_UNITS_PER_DAY = 2; 1 = half a day, 2 = one
 * day). There are no floats anywhere — never 0.5, never hundredths:
 * a half-day request is 1 unit, a full day is 2 units, and the ledger
 * balance is the integer sum of its rows (leave SPEC §4 R1, D-LVE-5
 * resolved to integer half-units). The DB stores days as
 * numeric(10, 2) strings; the mapper converts with
 * `daysStringFromHalfUnits` / `halfUnitsFromDaysString` below
 * (halfUnits = days * 2, exact at 2dp).
 */

/** "2026-01-05" -> the next business date, stepping one day at a time. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Every YYYY-MM-DD date from `startDate` to `endDate`, inclusive. */
export function eachDate(startDate: string, endDate: string): string[] {
  const dates: string[] = []
  let current = startDate
  while (current <= endDate) {
    dates.push(current)
    current = addDays(current, 1)
  }
  return dates
}

/** Two date ranges overlap (inclusive on both ends). */
export function rangesOverlap(
  aFrom: string,
  aTo: string,
  bFrom: string,
  bTo: string
): boolean {
  return aFrom <= bTo && bFrom <= aTo
}

/**
 * Integer half-day units -> the DB numeric(10, 2) string, always with
 * two decimals (1 -> "0.50", 3 -> "1.50", 4 -> "2.00", -4 -> "-2.00").
 * The stored shape is the 2dp string: the ledger, policy entitlement
 * and request day counts all read back as numeric(10, 2).
 */
export function daysStringFromHalfUnits(halfUnits: number): string {
  return (halfUnits / 2).toFixed(2)
}

/** DB numeric(10, 2) string -> integer half-day units ("1.5" -> 3). */
export function halfUnitsFromDaysString(days: string): number {
  return Math.round(Number.parseFloat(days) * 2)
}

/**
 * R2 — count the leave days in a range, in integer half-day units.
 * A day counts only when the shared resolver says WORKDAY: holidays
 * win over weekly-off days (attendance R6) and both are skipped, in
 * the organization time zone the caller already resolved the business
 * dates in (H3 / AC5).
 *
 * Half days: `startHalfDay` halves the first counted day,
 * `endHalfDay` halves the last counted day. When the range is a single
 * day and either flag is set, that day counts 1 unit (never 2 units
 * minus a half twice). The flags are the contracts names
 * (`startHalfDay` / `endHalfDay`); the DB columns are
 * `half_day_start` / `half_day_end`.
 */
export function countLeaveDays(input: {
  startDate: string
  endDate: string
  startHalfDay: boolean
  endHalfDay: boolean
  weeklyOffDays: readonly number[]
  holidays: ReadonlyArray<HolidayInput>
}): {
  daysHalfUnits: number
  countedDates: string[]
  skippedDates: string[]
} {
  const countedDates: string[] = []
  const skippedDates: string[] = []
  for (const date of eachDate(input.startDate, input.endDate)) {
    const { dayType } = resolveDayType({
      date,
      weeklyOffDays: input.weeklyOffDays,
      holidays: input.holidays,
    })
    if (dayType === "WORKDAY") countedDates.push(date)
    else skippedDates.push(date)
  }
  if (countedDates.length === 0) {
    return { daysHalfUnits: 0, countedDates, skippedDates }
  }
  let halfUnits = countedDates.length * 2
  const singleDay = countedDates.length === 1
  if (singleDay && (input.startHalfDay || input.endHalfDay)) {
    halfUnits = 1
  } else {
    if (input.startHalfDay) halfUnits -= 1
    if (input.endHalfDay) halfUnits -= 1
  }
  return { daysHalfUnits: halfUnits, countedDates, skippedDates }
}

/**
 * R1 — the balance is the SUM of the ledger, never a stored number.
 * Signed half-unit sums per entry type in, derived balance out
 * (contracts LeaveBalanceDtoSchema):
 * - accruedHalfUnits = ACCRUAL + CARRY_OVER + positive ADJUSTMENT
 * - usedHalfUnits = abs(USAGE + EXPIRY + negative ADJUSTMENT)
 * - balanceHalfUnits = accruedHalfUnits - usedHalfUnits
 * An ADJUSTMENT row therefore adds to the accrued side when positive
 * and to the used side when negative; USAGE / EXPIRY rows are stored
 * negative and CARRY_OVER / ACCRUAL rows positive.
 */
export function computeBalance(input: {
  accrualHalfUnits: number
  usageHalfUnits: number
  adjustmentHalfUnits: number
  expiryHalfUnits: number
  carryOverHalfUnits: number
}): {
  accruedHalfUnits: number
  usedHalfUnits: number
  balanceHalfUnits: number
} {
  const accruedHalfUnits =
    input.accrualHalfUnits +
    input.carryOverHalfUnits +
    Math.max(input.adjustmentHalfUnits, 0)
  const usedHalfUnits = Math.abs(
    Math.min(input.usageHalfUnits, 0) +
      Math.min(input.expiryHalfUnits, 0) +
      Math.min(input.adjustmentHalfUnits, 0)
  )
  return {
    accruedHalfUnits,
    usedHalfUnits,
    balanceHalfUnits: accruedHalfUnits - usedHalfUnits,
  }
}

/** Integer sum of signed ledger quantities (half-day units). */
export function sumLedgerHalfUnits(
  entries: ReadonlyArray<{ quantityHalfUnits: number }>
): number {
  return entries.reduce((sum, e) => sum + e.quantityHalfUnits, 0)
}

/** Idempotency key for one accrual row (R6): one row per employee, type and period. */
export function accrualIdempotencyKey(input: {
  orgId: string
  employeeId: string
  leaveTypeId: string
  period: string
}): string {
  return `${input.orgId}:${input.employeeId}:${input.leaveTypeId}:${input.period}`
}

/** An accrual period is "YYYY-MM". */
export function isValidAccrualPeriod(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period)
}

/** First and last business dates of an accrual period ("YYYY-MM"). */
export function accrualPeriodRange(period: string): {
  start: string
  end: string
} {
  const [year, month] = period.split("-").map(Number)
  const start = `${period}-01`
  const lastDay = new Date(Date.UTC(year ?? 0, month ?? 0, 0)).getUTCDate()
  return { start, end: `${period}-${String(lastDay).padStart(2, "0")}` }
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const leaveRules = {
  addDays,
  eachDate,
  rangesOverlap,
  daysStringFromHalfUnits,
  halfUnitsFromDaysString,
  countLeaveDays,
  computeBalance,
  sumLedgerHalfUnits,
  accrualIdempotencyKey,
  isValidAccrualPeriod,
  accrualPeriodRange,
}

export type LeaveRules = typeof leaveRules
