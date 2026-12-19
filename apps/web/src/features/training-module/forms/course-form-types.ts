import type { CourseStatus } from "../types.js"
import type { CourseFormValidation } from "./course-form-schema.js"

/** Localized strings shared by the create and update course forms. */
export type CourseFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: CourseFormValidation
  title: string
  description: string
  code: { label: string; placeholder: string }
  nameEn: { label: string; placeholder: string }
  nameAr: { label: string; placeholder: string }
  descriptionEn: { label: string; placeholder: string }
  descriptionAr: { label: string; placeholder: string }
  durationMinutes: { label: string; placeholder: string }
  providerName: { label: string; placeholder: string }
  mandatory: { label: string }
  validityMonths: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update course form (adds the status move). */
export type UpdateCourseFormCopy = CourseFormCopy & {
  status: { label: string; placeholder: string }
  statusOptions: { value: CourseStatus; label: string }[]
}
