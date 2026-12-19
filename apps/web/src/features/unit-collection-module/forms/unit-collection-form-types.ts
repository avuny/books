import type { FieldCopy } from "@workspace/ui/blocks/types"
import type {
  AsyncComboboxCopy,
  AsyncOptionsSource,
  ComboboxCreateAction,
  ComboboxEditAction,
} from "@workspace/ui/blocks/form"
import type { UnitCollectionFormValidation } from "./unit-collection-form-schema"

/** Values interpolated into the conversion templates ("1 {unit} = {amount} {base}"). */
export type ConversionLabels = { unit: string; base: string; amount: string }

/** Strings for the conversion input on each extra-unit row. */
export type UnitCollectionConversionCopy = {
  amount: FieldCopy
  /** aria-label of the direction select. */
  directionLabel: string
  /** "1 {unit} = {amount} {base}": one of the extra unit equals {amount} base units. */
  formatPerUnit: (labels: ConversionLabels) => string
  /** "1 {base} = {amount} {unit}": one base unit equals {amount} of the extra unit. */
  formatPerBase: (labels: ConversionLabels) => string
  /** Used for {unit} / {base} until the picker value resolves to a unit. */
  unitFallback: string
  baseFallback: string
  /** Shown for {amount} while the amount is empty, so the template still reads. */
  amountFallback: string
}

export type UnitCollectionExtraUnitsCopy = {
  label: string
  description: string
  /** Shown when the collection has no other units. */
  empty: string
  add: string
  remove: string
  /** Shown instead of the "add" button until the base unit is chosen. */
  pickBaseFirst: string
  unit: FieldCopy
  conversion: UnitCollectionConversionCopy
}

/** Localized strings shared by the create and update forms. */
export type UnitCollectionFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: UnitCollectionFormValidation
  title: string
  description: string
  name: FieldCopy
  baseUnit: FieldCopy
  /** Update only: why the base unit is shown as plain text. */
  baseUnitLocked: string
  /** Update only: why the conversion factors are fixed, shown when the collection is locked. */
  lockedHint?: string
  extraUnits: UnitCollectionExtraUnitsCopy
  submitLabel: string
  submittingLabel: string
}

/** Combobox pieces for one unit picker, injected by the composition component. */
export type UnitPicker = {
  copy: AsyncComboboxCopy
  source: AsyncOptionsSource
  /** Omit to hide the "Create new" footer. */
  createAction?: ComboboxCreateAction
  /** Omit to hide the edit icon on items. */
  editAction?: ComboboxEditAction
}

/**
 * Config passed to the extra-units field so it can create an independent
 * AsyncOptionsSource per row (avoids shared open/search state across rows).
 * Units of any type are allowed — the conversion factor is a product-specific scalar.
 */
export type ExtraUnitPickerConfig = {
  orgId: string
  copy: AsyncComboboxCopy
  /** Omit to hide the "Create new" footer in each row's picker. */
  createAction?: ComboboxCreateAction
  /** Omit to hide the edit icon in each row's picker. */
  editAction?: ComboboxEditAction
}

/** Known option labels, so existing rows show a name before the list is opened. */
export type UnitInitialOptions = Record<string, { id: string; name: string }>
