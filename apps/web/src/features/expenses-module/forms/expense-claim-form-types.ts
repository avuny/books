import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface ExpenseClaimLineFormCopy {
  category: FieldCopy
  expenseDate: FieldCopy
  description: FieldCopy
  amount: FieldCopy
}

export interface ExpenseClaimFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
  description: string
  employeeId: FieldCopy
  currency: FieldCopy
  lines: {
    title: string
    addLine: string
    removeLine: string
    noLines: string
    total: string
  }
  line: ExpenseClaimLineFormCopy
  note: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  invalidMoney: string
}
