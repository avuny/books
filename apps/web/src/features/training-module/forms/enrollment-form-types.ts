import type { EnrollmentResult, EnrollmentStatus } from "../types.js"
import type { EnrollmentFormValidation } from "./enrollment-form-schema.js"

/** Localized strings shared by the create and update enrollment forms. */
export type EnrollmentFormCopy = {
  title: string
  description: string
  session: { label: string; placeholder: string }
  employee: { label: string; placeholder: string }
  notes: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update enrollment form (attendance + result). */
export type UpdateEnrollmentFormCopy = EnrollmentFormCopy & {
  /** Already-translated validation messages for the update schema factory (#1176). */
  validation: EnrollmentFormValidation
  status: { label: string; placeholder: string }
  statusOptions: { value: EnrollmentStatus; label: string }[]
  result: { label: string; placeholder: string }
  resultOptions: { value: EnrollmentResult; label: string }[]
}
