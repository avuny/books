import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface ExpenseAdvanceFormCopy {
  title: string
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
