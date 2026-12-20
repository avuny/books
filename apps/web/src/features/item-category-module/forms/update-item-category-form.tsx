import { zodResolver } from "@hookform/resolvers/zod"
import { useMemo } from "react"
import { useForm } from "react-hook-form"

import { FormShell, SubmitButton } from "@workspace/ui/blocks/form"

import type { ItemCategoryDto } from "../types"
import { ItemCategoryFields } from "./item-category-fields"
import {
  createItemCategoryFormSchema,
  type ItemCategoryFormInput,
  type ItemCategoryFormValues,
} from "./item-category-form-schema"
import type {
  ItemCategoryFormCopy,
  ItemCategoryParentPicker,
  ItemCategoryTaxClassPicker,
} from "./item-category-form-types"

export type UpdateItemCategoryFormValues = ItemCategoryFormValues

type UpdateItemCategoryFormProps = {
  copy: ItemCategoryFormCopy
  parent: ItemCategoryParentPicker
  taxClass: ItemCategoryTaxClassPicker
  /** The category being edited; its values pre-fill the form. */
  category: ItemCategoryDto
  onSubmit: (values: UpdateItemCategoryFormValues) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function UpdateItemCategoryForm({
  copy,
  parent,
  taxClass,
  category,
  onSubmit,
  isPending,
  errorMessage,
}: UpdateItemCategoryFormProps) {
  const schema = useMemo(
    () => createItemCategoryFormSchema(copy.validation),
    [copy.validation]
  )

  const form = useForm<ItemCategoryFormInput, unknown, ItemCategoryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category.name,
      description: category.description ?? "",
      parentId: category.parentId ?? "",
      taxClassId: category.taxClassId ?? "",
      isActive: category.isActive,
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
          showIsActive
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
