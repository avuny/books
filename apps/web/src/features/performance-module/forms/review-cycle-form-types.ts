import type { ReviewCycleStatus } from "../types.js"
import type { ReviewCycleFormValidation } from "./review-cycle-form-schema.js"

/** Localized strings shared by the create and update cycle forms. */
export type ReviewCycleFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: ReviewCycleFormValidation
  title: string
  description: string
  name: { label: string; placeholder: string }
  periodStart: { label: string; placeholder: string }
  periodEnd: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update cycle form (adds template + status move). */
export type UpdateReviewCycleFormCopy = ReviewCycleFormCopy & {
  template: { label: string; placeholder: string }
  status: { label: string; placeholder: string }
  statusOptions: { value: ReviewCycleStatus; label: string }[]
}
