import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { CampaignChannel } from "../types.js"

/** Localized strings for the campaign create/update form. */
export type CampaignFormCopy = {
  title: string
  description: string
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
