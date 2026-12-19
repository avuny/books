import { z } from "@avuny/zod"
import {
  ITEM_CATEGORY_DESCRIPTION_MAX_LENGTH,
  ITEM_CATEGORY_NAME_MAX_LENGTH,
  ITEM_CATEGORY_NAME_MIN_LENGTH,
} from "@avuny/contracts"

import type { CreateItemCategoryInput, UpdateItemCategoryInput } from "../types"

/**
 * Already-translated validation messages for the item-category form, built by
 * the container from the `item-category` namespace (`validation.*`) and passed
 * into the schema factory (#1176, #1788). The schema takes only strings: no
 * `t()`, no locale branch, and no code naming any locale.
 */
export type ItemCategoryFormValidation = {
  nameRequired: string
}

/** A cleared combobox gives "" (or undefined): both mean "top level". */
const blankToNull = (value: unknown) =>
  value === "" || value === undefined ? null : value

/**
 * Form-level schema. Same bounds as the contracts schemas (they come from the same
 * constants); it only adds what a form needs: text inputs are always strings and a
 * cleared parent picker means "no parent".
 */
export function createItemCategoryFormSchema(
  validation: ItemCategoryFormValidation
) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(ITEM_CATEGORY_NAME_MIN_LENGTH, validation.nameRequired)
      .max(ITEM_CATEGORY_NAME_MAX_LENGTH),
    description: z.string().trim().max(ITEM_CATEGORY_DESCRIPTION_MAX_LENGTH),
    parentId: z.preprocess(blankToNull, z.string().uuid().nullable()),
    /** The class a sale resolves through when the item carries none (#1654). */
    taxClassId: z.preprocess(blankToNull, z.string().uuid().nullable()),
    isActive: z.boolean(),
  })
}

export type ItemCategoryFormInput = z.input<
  ReturnType<typeof createItemCategoryFormSchema>
>
export type ItemCategoryFormValues = z.output<
  ReturnType<typeof createItemCategoryFormSchema>
>

export function getCreateItemCategoryDefaults(): ItemCategoryFormInput {
  return {
    name: "",
    description: "",
    parentId: "",
    taxClassId: "",
    isActive: true,
  }
}

export function toCreateItemCategoryInput(
  values: ItemCategoryFormValues
): CreateItemCategoryInput {
  return {
    name: values.name,
    description: values.description || null,
    parentId: values.parentId,
    taxClassId: values.taxClassId,
  }
}

export function toUpdateItemCategoryInput(
  values: ItemCategoryFormValues
): UpdateItemCategoryInput {
  return {
    name: values.name,
    description: values.description || null,
    parentId: values.parentId,
    taxClassId: values.taxClassId,
    isActive: values.isActive,
  }
}
