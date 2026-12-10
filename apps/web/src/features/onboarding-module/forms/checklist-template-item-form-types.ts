import type { FieldCopy } from "@workspace/ui/blocks/form"

import type { ChecklistItemOwnerRole } from "../types.js"

/** Localized strings shared by the create and update template-item forms. */
export type ChecklistTemplateItemFormCopy = {
  title: string
  description: string
  titleEn: FieldCopy
  titleAr: FieldCopy
  ownerRole: FieldCopy
  ownerRoleOptions: { value: ChecklistItemOwnerRole; label: string }[]
  dueOffsetDays: FieldCopy
  sortOrder: FieldCopy
  isRequired: { label: string }
  submit: string
  submitting: string
}
