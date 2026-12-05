import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface ExpenseClaimLineFormCopy {
  category: FieldCopy
  expenseDate: FieldCopy
  description: FieldCopy
  amount: FieldCopy
}

export interface ExpenseClaimFormCopy {
  title: string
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
