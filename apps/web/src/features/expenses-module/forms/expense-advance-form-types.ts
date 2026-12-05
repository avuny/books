import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface ExpenseAdvanceFormCopy {
  employeeId: FieldCopy
  amount: FieldCopy
  currency: FieldCopy
  purpose: FieldCopy
  submitLabel: string
  submittingLabel: string
  invalidMoney: string
}
