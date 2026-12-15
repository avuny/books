/** Localized strings for the create feedback-request form. */
export type FeedbackRequestFormCopy = {
  title: string
  description: string
  respondent: { label: string; placeholder: string }
  isAnonymous: { label: string }
  submit: string
  submitting: string
}

/** Localized strings for the respond form. The respond action IS the
 * INVITED → SUBMITTED transition (D-PERF-17), so there is no status
 * select — the PATCH always carries status SUBMITTED. */
export type RespondFeedbackRequestFormCopy = {
  title: string
  description: string
  responseRating: { label: string }
  responseText: { label: string; placeholder: string }
  isAnonymous: { label: string }
  submit: string
  submitting: string
}
