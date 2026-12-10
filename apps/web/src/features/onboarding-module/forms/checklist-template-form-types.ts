import type { FieldCopy } from "@workspace/ui/blocks/form"

import type { ChecklistTemplateType } from "../types.js"

/** Localized strings shared by the create and update template forms. */
export type ChecklistTemplateFormCopy = {
  title: string
  description: string
  type: FieldCopy
  typeOptions: { value: ChecklistTemplateType; label: string }[]
  nameEn: FieldCopy
  nameAr: FieldCopy
  descriptionEn: FieldCopy
  descriptionAr: FieldCopy
  isActive: { label: string }
  submit: string
  submitting: string
}
