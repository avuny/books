import { useMemo, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, type Control } from "react-hook-form"

import { FormShell, SubmitButton } from "@workspace/ui/blocks/form"

import { UnitPricesFields } from "./unit-prices-fields"
import type { ItemDto } from "../types"
import { ItemFields } from "./item-fields"
import {
  getUpdateItemDefaults,
  updateItemFormSchema,
  type CreateItemFormInput,
  type UpdateItemFormInput,
  type UpdateItemFormValues,
} from "./item-form-schema"
import type {
  CollectionUnitOption,
  ItemFormCopy,
  ItemPickers,
  ShelfLifeUnitOption,
  ValuationOption,
} from "./item-form-types"

export type { UpdateItemFormValues }

type UpdateItemFormProps = {
  copy: ItemFormCopy
  /** Rendered under the tracking fields when Advanced Inventory is off (#824). */
  trackingNotice?: ReactNode
  pickers: ItemPickers
  valuationOptions: ValuationOption[]
  shelfLifeUnitOptions: ShelfLifeUnitOption[]
  /** The item being edited; its values pre-fill the form. */
  item: ItemDto
  /** Units of the item's collection (base first); empty while it loads. */
  collectionUnits: CollectionUnitOption[]
  onSubmit: (values: UpdateItemFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function UpdateItemForm({
  copy,
  trackingNotice,
  pickers,
  valuationOptions,
  shelfLifeUnitOptions,
  item,
  collectionUnits,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateItemFormProps) {
  // Derived schema (FORMS.md): built from the already-translated copy, so
  // the messages follow the user's language with no t() in this form.
  const schema = useMemo(
    () => updateItemFormSchema(copy.validation),
    [copy.validation]
  )
  const form = useForm<UpdateItemFormInput, unknown, UpdateItemFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getUpdateItemDefaults(item),
  })

  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={errorMessage}
    >
      <form
        onSubmit={form.handleSubmit((values) => onSubmit(values))}
        noValidate
        className="space-y-6"
      >
        <ItemFields
          trackingNotice={trackingNotice}
          // Create and update inputs have the same shape (the collection field is just never shown).
          control={
            form.control as unknown as Control<CreateItemFormInput, any, any>
          }
          copy={copy}
          pickers={pickers}
          valuationOptions={valuationOptions}
          shelfLifeUnitOptions={shelfLifeUnitOptions}
          showIsActive
          showPrices={false}
          disabled={isPending}
        />

        <UnitPricesFields
          control={
            form.control as unknown as Control<CreateItemFormInput, any, any>
          }
          copy={copy.unitPrices}
          units={collectionUnits}
          disabled={isPending}
        />

        <SubmitButton
          className="w-full"
          loading={isPending}
          label={copy.submitLabel}
          loadingLabel={copy.submittingLabel}
        />
      </form>
    </FormShell>
  )
}
