import type { FieldCopy } from "@workspace/ui/blocks/types"

/** Localized strings shared by the create and update forms. */
export type AssemblyCostTypeFormCopy = {
  title: string
  description: string
  name: FieldCopy
  kind: FieldCopy
  rate: FieldCopy
  unitLabel: FieldCopy
  notes: FieldCopy
  submitLabel: string
  submittingLabel: string
  /** Rate failed the decimal/minor-unit check. */
  invalidRate: string
  /** Kind select options, in display order. */
  kindOptions: { value: string; label: string }[]
}
