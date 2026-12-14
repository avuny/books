import type { FieldCopy } from "@workspace/ui/blocks/types"

/** Localized strings shared by the create and update deal forms. */
export type OpportunityFormCopy = {
  title: string
  description: string
  lead: FieldCopy
  owner: FieldCopy
  dealTitle: FieldCopy // not "title": clashes with the form title above
  amount: FieldCopy
  currency: FieldCopy
  expectedCloseDate: FieldCopy
  submitLabel: string
  submittingLabel: string
}
