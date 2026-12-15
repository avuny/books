import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface DecideExpenseFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
  description: string
  decision: FieldCopy
  approveOption: string
  rejectOption: string
  note: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
}
