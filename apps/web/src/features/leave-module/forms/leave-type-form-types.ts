import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { LeaveFormValidationStrings } from "./leave-form-validation.js"

/** Localized strings for the leave-type create/update form. */
export type LeaveTypeFormCopy = {
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: LeaveFormValidationStrings
  title: string
  description: string
  code: FieldCopy
  nameEn: FieldCopy
  nameAr: FieldCopy
  paid: FieldCopy & {
    options: { value: "paid" | "unpaid"; label: string }[]
  }
  requiresAttachment: FieldCopy & {
    options: { value: "required" | "not-required"; label: string }[]
  }
  carryOverMode: FieldCopy & {
    options: {
      value: "NONE" | "CARRY_ALL" | "CARRY_UP_TO_DAYS"
      label: string
    }[]
  }
  maxConsecutiveDays: FieldCopy
  submitLabel: string
  submittingLabel: string
}
