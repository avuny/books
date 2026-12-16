import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface PayoutFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
  description: string
  method: FieldCopy
  cashOption: string
  bankOption: string
  paymentAccountId: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
}
