import type { FieldCopy } from "@workspace/ui/blocks/types"

export interface ExpenseCategoryFormCopy {
  title: string
  description: string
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
  status: FieldCopy
  statusDraft: string
  statusActive: string
  statusInactive: string
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  invalidMoney: string
}
