import type { CalculatorCopy } from "@workspace/ui/blocks/calculator"
import type { FieldCopy } from "@workspace/ui/blocks/types"

export type OptionItem = {
  value: string
  label: string
  direction?: string
  code?: string
}

export type InventoryAdjustmentFormCopy = {
  title: string
  description: string
  referenceNumber: FieldCopy
  date: FieldCopy
  warehouse: FieldCopy
  direction: {
    label: string
    decrease: string
    increase: string
    both: string
  }
  reason: FieldCopy
  formDescription: FieldCopy
  linesTitle: string
  addLine: string
  removeLine: string
  noLines: string
  /** Shown when a refusal carries no message of its own, so a failed save is never silent (#1548). */
  saveFailed: string
  fields: {
    item: FieldCopy
    location: FieldCopy
    unit: FieldCopy
    batch: FieldCopy
    newBatch?: string
    countedQuantity: FieldCopy
    unitCost: FieldCopy
    zeroCostReason: FieldCopy
    zeroCostReasons: { value: string; label: string }[]
    systemQuantity: string
    systemQuantityLocationTotal: string
    batchRequired: string
    batchEmpty: string
    directionMismatch: string
    difference: string
    notes: FieldCopy
  }
  calculator: CalculatorCopy
  submitDraftLabel: string
  submittingDraftLabel: string
  submitConfirmLabel: string
  submittingConfirmLabel: string
  confirmDialogTitle: string
  confirmDialogDescription: string
  cancelLabel: string
}
