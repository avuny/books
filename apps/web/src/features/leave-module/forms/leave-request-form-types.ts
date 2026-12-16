import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"
import type { HalfDayOption } from "./leave-request-form-schema.js"

/**
 * Live day-count / balance display, computed by the container (the
 * server counts working days; the web never does). The pure form only
 * renders the state it is given.
 */
export type LeaveDayCountDisplay =
  | { status: "idle" }
  | { status: "loading"; text: string }
  | { status: "ready"; text: string }
  | { status: "error"; text: string }

export type LeaveBalanceDisplay =
  | { status: "unknown"; text: string }
  | { status: "loading"; text: string }
  | { status: "ready"; text: string }

/** Localized strings for the leave-request create/update form. */
export type LeaveRequestFormCopy = {
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: LeaveFormValidationStrings
  title: string
  description: string
  leaveType: FieldCopy
  employeeId: FieldCopy
  startDate: FieldCopy
  endDate: FieldCopy
  startHalfDay: FieldCopy & {
    options: { value: HalfDayOption; label: string }[]
  }
  endHalfDay: FieldCopy & {
    options: { value: HalfDayOption; label: string }[]
  }
  reason: FieldCopy
  /** Shown when the requested days are more than the available balance. */
  insufficientBalance: string
  submitLabel: string
  submittingLabel: string
}
