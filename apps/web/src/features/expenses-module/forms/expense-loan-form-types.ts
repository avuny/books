import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface ExpenseLoanFormCopy {
  title: string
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
