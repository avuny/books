import type { ChecklistItemOwnerRole } from "../types.js"

/** Localized strings shared by the create and update template-item forms. */
export type ChecklistTemplateItemFormCopy = {
  title: string
  description: string
  titleEn: { label: string; placeholder: string }
  titleAr: { label: string; placeholder: string }
  ownerRole: { label: string; placeholder: string }
  ownerRoleOptions: { value: ChecklistItemOwnerRole; label: string }[]
  dueOffsetDays: { label: string; placeholder: string }
  sortOrder: { label: string; placeholder: string }
  isRequired: { label: string }
  submit: string
  submitting: string
}
