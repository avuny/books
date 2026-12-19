import type {
  FinalSettlementLineKind,
  FinalSettlementLineSourceType,
} from "../types.js"
import type { FinalSettlementLineFormValidation } from "./final-settlement-line-form-schema.js"

/** Localized strings for the create-settlement-line form. */
export type FinalSettlementLineFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: FinalSettlementLineFormValidation
  title: string
  description: string
  kind: { label: string; placeholder: string }
  kindOptions: { value: FinalSettlementLineKind; label: string }[]
  sourceType: { label: string; placeholder: string }
  sourceTypeOptions: { value: FinalSettlementLineSourceType; label: string }[]
  sourceId: { label: string; placeholder: string }
  label: { label: string; placeholder: string }
  amountMinor: { label: string; placeholder: string }
  balanceHalfUnits: { label: string; placeholder: string }
  isPayable: { label: string }
  note: { label: string; placeholder: string }
  sortOrder: { label: string; placeholder: string }
  submit: string
  submitting: string
}

/** Localized strings for the update-settlement-line form (kind/source never change). */
export type UpdateFinalSettlementLineFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: FinalSettlementLineFormValidation
  title: string
  description: string
  label: { label: string; placeholder: string }
  amountMinor: { label: string; placeholder: string }
  balanceHalfUnits: { label: string; placeholder: string }
  isPayable: { label: string }
  note: { label: string; placeholder: string }
  submit: string
  submitting: string
}
