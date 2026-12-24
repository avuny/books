import type { ApplicantFormValidation } from "./applicant-form-schema.js"

export type ApplicantFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: ApplicantFormValidation
  title: string
  description: string
  fullName: { label: string; placeholder: string }
  email: { label: string; placeholder: string }
  phone: { label: string; placeholder: string }
  source: { label: string; placeholder: string }
  submit: string
  submitting: string
}
