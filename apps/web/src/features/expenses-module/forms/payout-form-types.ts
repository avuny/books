import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface PayoutFormCopy {
  title: string
  description: string
  method: FieldCopy
  cashOption: string
  bankOption: string
  paymentAccountId: FieldCopy
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
}
