import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface SettleExpenseAdvanceFormCopy {
  amount: FieldCopy
  categoryId: FieldCopy
  expenseDate: FieldCopy
  description: FieldCopy
  submitLabel: string
  submittingLabel: string
  invalidMoney: string
}
