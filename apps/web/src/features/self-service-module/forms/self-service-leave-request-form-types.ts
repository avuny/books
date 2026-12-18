import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { SelfServiceFormValidationStrings } from "./self-service-form-validation.js"
import type { HalfDayOption } from "./self-service-leave-request-form-schema.js"

/**
 * Localized strings for the /me leave-request form. The leave-type
 * picker is the leave module's async combobox (same component and
 * e2e interaction as the leave module's own form); the form itself is
 * new — it has no employeeId field (R1).
 */
export type SelfServiceLeaveRequestFormCopy = {
  title: string
  description: string
  leaveType: FieldCopy
  startDate: FieldCopy
  endDate: FieldCopy
  startHalfDay: FieldCopy & {
    options: { value: HalfDayOption; label: string }[]
  }
  endHalfDay: FieldCopy & {
    options: { value: HalfDayOption; label: string }[]
  }
  reason: FieldCopy
  insufficientBalance: string
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  validation: SelfServiceFormValidationStrings
}
