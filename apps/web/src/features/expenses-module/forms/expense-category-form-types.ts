import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface ExpenseCategoryFormCopy {
  code: FieldCopy
  nameEn: FieldCopy
  nameAr: FieldCopy
  descriptionEn: FieldCopy
  descriptionAr: FieldCopy
  expenseMappingKey: FieldCopy
  requiresReceipt: FieldCopy
  requiresReceiptYes: string
  requiresReceiptNo: string
  approvalThreshold: FieldCopy
  submitLabel: string
  submittingLabel: string
  invalidMoney: string
}
