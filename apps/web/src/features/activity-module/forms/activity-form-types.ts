import type { FieldCopy } from "@workspace/ui/blocks/types"
import type { AsyncComboboxCopy } from "@workspace/ui/blocks/form"

import type { ActivityType } from "../types.js"

/** Localized strings shared by the create and update forms. */
export type ActivityFormCopy = {
  title: string
  description: string
  parentKind: FieldCopy
  lead: FieldCopy
  opportunity: FieldCopy
  type: FieldCopy & { options: { value: ActivityType; label: string }[] }
  titleField: FieldCopy
  body: FieldCopy
  dueAt: FieldCopy
  assignee: FieldCopy
  submitLabel: string
  submittingLabel: string
}

/** Localized strings for the complete dialog. */
export type CompleteActivityFormCopy = {
  title: string
  description: string
  outcome: FieldCopy
  createFollowUpLabel: string
  followUpTitle: FieldCopy
  followUpBody: FieldCopy
  followUpDueAt: FieldCopy
  followUpAssignee: FieldCopy
  submitLabel: string
  submittingLabel: string
}

/** Localized strings for the cancel dialog. */
export type CancelActivityFormCopy = {
  title: string
  description: string
  reason: FieldCopy
  submitLabel: string
  submittingLabel: string
}

/** Shared combobox strings (from the `common` namespace via the lead-module pattern). */
export type ActivityComboboxCopy = AsyncComboboxCopy
