import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ProfileChangeRequestField } from "../types.js"

/** Localized strings for the profile-change-request form. */
export type ProfileChangeRequestFormCopy = {
  title: string
  description: string
  field: FieldCopy & {
    options: { value: ProfileChangeRequestField; label: string }[]
  }
  proposedValue: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
}
