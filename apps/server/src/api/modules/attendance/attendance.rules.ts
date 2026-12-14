import { minutesSinceDateStart } from "./holiday-resolver.js"

/** The shift times a computation needs (HH:mm wall-clock times). */
export type ShiftTimes = {
  startTime: string
  endTime: string
  breakMinutes: number
  graceMinutes: number
  crossesMidnight: boolean
}

/** The overtime rule in force on the work date (R4: rates/caps are data). */
export type OvertimeRuleInForce = {
  dailyCapMinutes: number | null
  monthlyCapMinutes: number | null
}

export type ComputedMinutes = {
  lateMinutes: number
  earlyMinutes: number
  workedMinutes: number
  overtimeMinutes: number
}

/** "09:30" -> 570 (minutes since midnight). */
export function parseTimeOfDay(value: string): number {
  const [hours, minutes] = value.split(":")
  return Number.parseInt(hours ?? "0", 10) * 60 + Number.parseInt(minutes ?? "0", 10)
}

/**
 * A shift ending at or before its start time crosses midnight, so
 * `crossesMidnight` must be true then (contracts superRefine; the
 * service re-checks the stored shift after every patch).
 */
export function validateShiftTimes(
  startTime: string,
  endTime: string,
  crossesMidnight: boolean
): boolean {
  if (parseTimeOfDay(endTime) <= parseTimeOfDay(startTime)) {
    return crossesMidnight
  }
  return true
}

/**
 * Two effective ranges overlap. A null end is open-ended. Pure, so the
 * service can check shift assignments and overtime rules with the same
 * helper (both refuse overlaps with 409).
 */
export function rangesOverlap(
  aFrom: string,
  aTo: string | null,
  bFrom: string,
  bTo: string | null
): boolean {
  const aEnd = aTo ?? "9999-12-31"
  const bEnd = bTo ?? "9999-12-31"
  return aFrom <= bEnd && bFrom <= aEnd
}

/**
 * R2 + R4 — compute a record's stored minutes at close, from the times
 * and the shift in force on the work date. The caller resolves the
 * shift, the day type (R6) and the overtime rule in force on that date
 * (R4); this function only does the arithmetic, so it is unit-testable
 * without a repository.
 *
 * - late: minutes checked in after start + grace (0 when on time).
 * - early: minutes checked out before the scheduled end (0 when the
 *   employee stayed to the end or later).
 * - worked: check-out minus check-in minus the shift break, floored
 *   at 0. Without a shift in force there is no break, no late and no
 *   early — worked is just the elapsed minutes.
 * - overtime: minutes checked out after the scheduled end, capped by
 *   the rule's daily cap and by what is left of its monthly cap (the
 *   caller passes the overtime already stored for this employee in
 *   the calendar month, excluding this record). Without a shift in
 *   force, or without a rule in force, overtime is the raw value (or
 *   0 with no shift) and no cap applies.
 *
 * The multiplier is NOT applied here: it is rule data the payroll
 * module reads with the stored minutes. No statutory figure appears
 * in this file (H9).
 */
export function computeAttendanceMinutes(input: {
  checkInAt: Date
  checkOutAt: Date
  workDate: string
  timeZone: string
  shift: ShiftTimes | null
  overtimeRule: OvertimeRuleInForce | null
  overtimeMinutesThisMonth: number
}): ComputedMinutes {
  const inMinutes = minutesSinceDateStart(
    input.checkInAt,
    input.timeZone,
    input.workDate
  )
  const outMinutes = minutesSinceDateStart(
    input.checkOutAt,
    input.timeZone,
    input.workDate
  )
  const elapsed = outMinutes - inMinutes
  const shift = input.shift
  if (!shift) {
    return {
      lateMinutes: 0,
      earlyMinutes: 0,
      workedMinutes: Math.max(0, elapsed),
      overtimeMinutes: 0,
    }
  }
  const startMinutes = parseTimeOfDay(shift.startTime)
  let endMinutes = parseTimeOfDay(shift.endTime)
  if (endMinutes <= startMinutes) endMinutes += 1440
  const lateMinutes = Math.max(
    0,
    inMinutes - startMinutes - shift.graceMinutes
  )
  const earlyMinutes = Math.max(0, endMinutes - outMinutes)
  const workedMinutes = Math.max(0, elapsed - shift.breakMinutes)
  let overtimeMinutes = Math.max(0, outMinutes - endMinutes)
  const rule = input.overtimeRule
  if (rule) {
    if (rule.dailyCapMinutes !== null) {
      overtimeMinutes = Math.min(overtimeMinutes, rule.dailyCapMinutes)
    }
    if (rule.monthlyCapMinutes !== null) {
      overtimeMinutes = Math.min(
        overtimeMinutes,
        Math.max(0, rule.monthlyCapMinutes - input.overtimeMinutesThisMonth)
      )
    }
  }
  return { lateMinutes, earlyMinutes, workedMinutes, overtimeMinutes }
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const attendanceRules = {
  parseTimeOfDay,
  validateShiftTimes,
  rangesOverlap,
  computeAttendanceMinutes,
}

export type AttendanceRules = typeof attendanceRules
