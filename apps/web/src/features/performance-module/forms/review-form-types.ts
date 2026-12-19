import type { ReviewRatingScale, ReviewStatus } from "../types.js"

/** Localized strings shared by the create review form. */
export type ReviewFormCopy = {
  title: string
  description: string
  cycle: { label: string; placeholder: string }
  employee: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update review form (side-by-side sections). */
export type UpdateReviewFormCopy = {
  title: string
  description: string
  selfSectionsTitle: string
  managerSectionsTitle: string
  sectionText: { placeholder: string }
  sectionRating: { label: string }
  finalRating: { label: string }
  /** Shown when the review has no rating scale (#1349 legacy rows). */
  noRatingScale: string
  status: { label: string; placeholder: string }
  statusOptions: { value: ReviewStatus; label: string }[]
  submit: string
  submitting: string
}

/** Rating-scale data from the review snapshot, shown as muted text (not a form field). */
export type ReviewRatingScaleView = ReviewRatingScale | null
