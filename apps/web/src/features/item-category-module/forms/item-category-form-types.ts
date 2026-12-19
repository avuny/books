import type { FieldCopy } from "@workspace/ui/blocks/types"
import type {
  AsyncComboboxCopy,
  AsyncOptionsSource,
} from "@workspace/ui/blocks/form"
import type { ItemCategoryFormValidation } from "./item-category-form-schema"

/** Localized strings shared by the create and update forms. */
export type ItemCategoryFormCopy = {
  /** Already-translated validation messages for the schema factory (#1176). */
  validation: ItemCategoryFormValidation
  title: string
  description: string
  name: FieldCopy
  categoryDescription: FieldCopy
  parent: FieldCopy
  /** The tax class picker (#1654). */
  taxClass: FieldCopy
  isActive: FieldCopy
  submitLabel: string
  submittingLabel: string
}

/** Everything the tax-class combobox needs, injected by the composition component (#1654). */
export type ItemCategoryTaxClassPicker = {
  copy: AsyncComboboxCopy
  source: AsyncOptionsSource
  /** Edit forms: the current class, so its name shows before the list loads. */
  initialOption?: { id: string; name: string } | null
}

/** Everything the parent-category combobox needs, injected by the composition component. */
export type ItemCategoryParentPicker = {
  copy: AsyncComboboxCopy
  source: AsyncOptionsSource
  /** Edit forms: the current parent, so its name shows before the list loads. */
  initialOption?: { id: string; name: string } | null
}
