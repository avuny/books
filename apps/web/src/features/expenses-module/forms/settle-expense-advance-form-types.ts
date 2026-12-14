import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface SettleExpenseAdvanceFormCopy {
  title: string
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
