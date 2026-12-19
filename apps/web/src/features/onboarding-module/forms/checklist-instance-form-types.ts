import type { ChecklistInstanceFormValidation } from "./checklist-instance-form-schema.js"

/** Localized strings for the create-instance form. */
export type ChecklistInstanceFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: ChecklistInstanceFormValidation
  title: string
  description: string
  template: { label: string; placeholder: string }
  employee: { label: string; placeholder: string }
  startDate: { label: string; placeholder: string }
  dueDate: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update-instance form (due date / notes only). */
export type UpdateChecklistInstanceFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: ChecklistInstanceFormValidation
  title: string
  description: string
  dueDate: { label: string; placeholder: string }
  notes: { label: string; placeholder: string }
  submit: string
  submitting: string
}
