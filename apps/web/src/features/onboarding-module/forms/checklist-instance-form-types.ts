import type { FieldCopy } from "@workspace/ui/blocks/form"

/** Localized strings for the create-instance form. */
export type ChecklistInstanceFormCopy = {
  title: string
  description: string
  template: FieldCopy
  employee: FieldCopy
  startDate: FieldCopy
  dueDate: FieldCopy
  submit: string
  submitting: string
}

/** Localized strings for the update-instance form (due date / notes only). */
export type UpdateChecklistInstanceFormCopy = {
  title: string
  description: string
  dueDate: FieldCopy
  notes: FieldCopy
  submit: string
  submitting: string
}
