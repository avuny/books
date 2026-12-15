import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface SettleExpenseAdvanceFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
  formDescription: string
  amount: FieldCopy
  categoryId: FieldCopy
  expenseDate: FieldCopy
  description: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  invalidMoney: string
}
