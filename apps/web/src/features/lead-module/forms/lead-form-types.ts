import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { LeadSource } from "../types.js"

/** Localized strings for the lead create/update form. */
export type LeadFormCopy = {
  title: string
  description: string
  owner: FieldCopy
  contactName: FieldCopy
  companyName: FieldCopy
  email: FieldCopy
  phone: FieldCopy
  source: FieldCopy & { options: { value: LeadSource; label: string }[] }
  submitLabel: string
  submittingLabel: string
}
