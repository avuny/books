import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface ExpenseAdvanceFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
  description: string
  employeeId: FieldCopy
  amount: FieldCopy
  currency: FieldCopy
  purpose: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  invalidMoney: string
}
