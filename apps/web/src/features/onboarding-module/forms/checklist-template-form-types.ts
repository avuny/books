import type { ChecklistTemplateType } from "../types.js"

/** Localized strings shared by the create and update template forms. */
export type ChecklistTemplateFormCopy = {
  title: string
  description: string
  type: { label: string; placeholder: string }
  typeOptions: { value: ChecklistTemplateType; label: string }[]
  nameEn: { label: string; placeholder: string }
  nameAr: { label: string; placeholder: string }
  descriptionEn: { label: string; placeholder: string }
  descriptionAr: { label: string; placeholder: string }
  isActive: { label: string }
  submit: string
  submitting: string
}
