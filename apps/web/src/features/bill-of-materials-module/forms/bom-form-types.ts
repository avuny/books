import type { FieldCopy } from "@workspace/ui/blocks/types"

/** Localized strings shared by the create and update forms. */
export type BomFormCopy = {
  title: string
  description: string
  code: FieldCopy
  name: FieldCopy
  outputItem: FieldCopy
  unit: FieldCopy
  outputQty: FieldCopy
  notes: FieldCopy
  componentsTitle: string
  addComponent: string
  component: FieldCopy
  quantity: FieldCopy
  scrap: FieldCopy
  /** aria-label of the button that removes a component row. */
  removeComponent: string
  costLinesTitle: string
  addCostLine: string
  costType: FieldCopy
  costDescription: FieldCopy
  rate: FieldCopy
  amount: FieldCopy
  scalesWithQty: string
  /** aria-label of the button that removes a cost line row. */
  removeCostLine: string
  submitLabel: string
  submittingLabel: string
  cancelLabel: string
  /** One message for any failed field check. */
  invalid: string
}

/** A component row while it is being edited. */
export type BomLineDraft = {
  itemId: string
  unitId: string
  quantity: string
  scrapPercent: string
}

/** A cost line row while it is being edited. Amounts are the decimals a user types. */
export type BomCostDraft = {
  costTypeId: string
  description: string
  quantity: string
  rate: string
  amount: string
  scalesWithQty: boolean
}

/** The header fields while they are being edited. */
export type BomHeaderDraft = {
  code: string
  name: string
  outputItemId: string
  outputUnitId: string
  outputQty: string
  notes: string
}
