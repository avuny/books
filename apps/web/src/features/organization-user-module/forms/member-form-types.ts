import type { FieldCopy } from "@workspace/ui/blocks/types"

/** Localized strings for the edit-username form. */
export type EditMemberFormCopy = {
  username: FieldCopy
  submitLabel: string
  submittingLabel: string
}

/** Localized strings for the member-roles form. */
export type MemberRolesFormCopy = {
  legend: string
  empty: string
  submitLabel: string
  submittingLabel: string
}

/** Localized strings for the transfer-ownership form. */
export type TransferOwnershipFormCopy = {
  confirmCode: FieldCopy
  submitLabel: string
  submittingLabel: string
}
