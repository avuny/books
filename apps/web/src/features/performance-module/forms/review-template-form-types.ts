import type { ReviewTemplateFormValidation } from "./review-template-form-schema.js"

/** Localized strings shared by the create and update template forms. */
export type ReviewTemplateFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: ReviewTemplateFormValidation
  title: string
  description: string
  name: { label: string; placeholder: string }
  sectionsTitle: string
  sectionKey: { label: string; placeholder: string }
  sectionTitle: { label: string; placeholder: string }
  sectionDescription: { label: string; placeholder: string }
  sortOrder: { label: string; placeholder: string }
  ratingScaleTitle: string
  ratingMin: { label: string }
  ratingMax: { label: string }
  ratingValue: { label: string }
  ratingLabel: { label: string }
  isActive: { label: string }
  add: string
  remove: string
  submit: string
  submitting: string
}
