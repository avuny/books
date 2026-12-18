import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { LeadSource } from "../types.js"
import type { LeadFormValidationStrings } from "./lead-form-schema.js"

/** Localized strings for the lead create/update form. */
export type LeadFormCopy = {
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: LeadFormValidationStrings
  title: string
  description: string
  owner: FieldCopy
  contactName: FieldCopy
  companyName: FieldCopy
  email: FieldCopy
  phone: FieldCopy
  source: FieldCopy & { options: { value: LeadSource; label: string }[] }
  /** Create form only: the campaign picker. Hidden once a Lead has a campaign_id. */
  campaign: FieldCopy
  submitLabel: string
  submittingLabel: string
}
