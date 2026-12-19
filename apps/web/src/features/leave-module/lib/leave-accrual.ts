import type { RunLeaveAccrualReason } from "../types.js"

/**
 * Every skip reason the accrual run can report (#1571). The panel must
 * label each one: a bare `skipped` count with no reason is the bug
 * #1791 was filed for, so an unlabelled reason must never render raw
 * without a fallback the reader can act on.
 */
export const LEAVE_ACCRUAL_REASONS: readonly RunLeaveAccrualReason[] = [
  "NO_ACCRUAL_RATE_CONFIGURED",
  "ALREADY_ACCRUED",
  "NO_MATCHING_POLICY",
  "POLICY_SCOPE_UNSUPPORTED",
  "EMPLOYEE_NOT_FOUND",
]

/** Same rule the server enforces (`HR_LEAVE_ACCRUAL_INVALID_PERIOD`). */
export function isValidAccrualPeriod(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period)
}

/** `YYYY-MM` for the month containing `date`, in local time. */
export function currentAccrualPeriod(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  return `${date.getFullYear()}-${month}`
}
