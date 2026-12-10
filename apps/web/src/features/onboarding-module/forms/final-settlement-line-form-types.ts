import type { FieldCopy } from "@workspace/ui/blocks/form"

import type {
  FinalSettlementLineKind,
  FinalSettlementLineSourceType,
} from "../types.js"

/** Localized strings for the create-settlement-line form. */
export type FinalSettlementLineFormCopy = {
  title: string
  description: string
  kind: FieldCopy
  kindOptions: { value: FinalSettlementLineKind; label: string }[]
  sourceType: FieldCopy
  sourceTypeOptions: { value: FinalSettlementLineSourceType; label: string }[]
  sourceId: FieldCopy
  label: FieldCopy
  amountMinor: FieldCopy
  balanceHalfUnits: FieldCopy
  isPayable: { label: string }
  note: FieldCopy
  sortOrder: FieldCopy
  submit: string
  submitting: string
}

/** Localized strings for the update-settlement-line form (kind/source never change). */
export type UpdateFinalSettlementLineFormCopy = {
  title: string
  description: string
  label: FieldCopy
  amountMinor: FieldCopy
  balanceHalfUnits: FieldCopy
  isPayable: { label: string }
  note: FieldCopy
  submit: string
  submitting: string
}
