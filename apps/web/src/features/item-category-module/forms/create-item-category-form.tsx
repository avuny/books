import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import { FormShell, SubmitButton } from "@workspace/ui/blocks/form"

import { ItemCategoryFields } from "./item-category-fields"
import {
  createItemCategoryFormSchema,
  getCreateItemCategoryDefaults,
  type ItemCategoryFormInput,
  type ItemCategoryFormValues,
} from "./item-category-form-schema"
import type {
  ItemCategoryFormCopy,
  ItemCategoryParentPicker,
  ItemCategoryTaxClassPicker,
} from "./item-category-form-types"

export type CreateItemCategoryFormValues = ItemCategoryFormValues

type CreateItemCategoryFormProps = {
  copy: ItemCategoryFormCopy
  parent: ItemCategoryParentPicker
  taxClass: ItemCategoryTaxClassPicker
  defaultName?: string
  onSubmit: (values: CreateItemCategoryFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function CreateItemCategoryForm({
  copy,
  parent,
  taxClass,
  defaultName,
  onSubmit,
  isPending,
  errorMessage,
}: CreateItemCategoryFormProps) {
  const schema = useMemo(
    () => createItemCategoryFormSchema(copy.validation),
    [copy.validation]
  )

  const form = useForm<ItemCategoryFormInput, unknown, ItemCategoryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...getCreateItemCategoryDefaults(),
      name: defaultName ?? "",
    },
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
        <ItemCategoryFields
          control={form.control}
          copy={copy}
          parent={parent}
          taxClass={taxClass}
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
