import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface ExpenseLoanFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
  description: string
  employeeId: FieldCopy
  principal: FieldCopy
  currency: FieldCopy
  purpose: FieldCopy
  installmentCount: FieldCopy
  firstDueDate: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  invalidMoney: string
}
