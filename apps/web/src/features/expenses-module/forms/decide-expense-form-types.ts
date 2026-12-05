import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface DecideExpenseFormCopy {
  title: string
  description: string
  decision: FieldCopy
  approveOption: string
  rejectOption: string
  note: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
}
