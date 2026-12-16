import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { CampaignChannel } from "../types.js"
import type { CampaignFormValidationStrings } from "./campaign-form-schema.js"

/** Localized strings for the campaign create/update form. */
export type CampaignFormCopy = {
  title: string
  description: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: CampaignFormValidationStrings
  owner: FieldCopy
  name: FieldCopy
  channel: FieldCopy & { options: { value: CampaignChannel; label: string }[] }
  startDate: FieldCopy
  endDate: FieldCopy
  costMinor: FieldCopy
  currencyCode: FieldCopy
  submitLabel: string
  submittingLabel: string
}
