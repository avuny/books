import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"

/** Localized strings for the reject dialog (a reason is required). */
export type RejectLeaveRequestFormCopy = {
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: LeaveFormValidationStrings
  title: string
  description: string
  reason: FieldCopy
  submitLabel: string
  submittingLabel: string
}
