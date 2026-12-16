import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { ExpensesFormValidationStrings } from "./expenses-form-validation.js"

export interface ExpenseCategoryFormCopy {
  title: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: ExpensesFormValidationStrings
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
