import type { FieldCopy } from "@workspace/ui/blocks/types"
import type { AssemblyCostTypeFormValidation } from "./assembly-cost-type-form-schema"

/** Localized strings shared by the create and update forms. */
export type AssemblyCostTypeFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: AssemblyCostTypeFormValidation
  title: string
  description: string
  name: FieldCopy
  kind: FieldCopy
  expenseAccount: FieldCopy
  rate: FieldCopy
  unitLabel: FieldCopy
  notes: FieldCopy
  submitLabel: string
  submittingLabel: string
  /** Rate failed the decimal/minor-unit check. */
  invalidRate: string
  /** Kind select options, in display order. */
  kindOptions: { value: string; label: string }[]
  /** Expense account options; the first entry is the "no account" choice. */
  expenseAccountOptions: { value: string; label: string }[]
}
