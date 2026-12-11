/** Localized strings for the create-instance form. */
export type ChecklistInstanceFormCopy = {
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
  title: string
  description: string
  dueDate: { label: string; placeholder: string }
  notes: { label: string; placeholder: string }
  submit: string
  submitting: string
}
