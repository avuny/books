import type { ReviewCycleStatus } from "../types.js"

/** Localized strings shared by the create and update cycle forms. */
export type ReviewCycleFormCopy = {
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
