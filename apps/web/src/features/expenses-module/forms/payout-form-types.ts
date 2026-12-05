import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface PayoutFormCopy {
  method: FieldCopy
  cashOption: string
  bankOption: string
  paymentAccountId: FieldCopy
  submitLabel: string
  submittingLabel: string
}
