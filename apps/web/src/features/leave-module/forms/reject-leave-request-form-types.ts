import type { FieldCopy } from "@workspace/ui/blocks/types"

/** Localized strings for the reject dialog (a reason is required). */
export type RejectLeaveRequestFormCopy = {
  title: string
  description: string
  reason: FieldCopy
  submitLabel: string
  submittingLabel: string
}
