import { useTranslation } from "react-i18next"

import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy"
import { useTaxClassOptions } from "../../tax-module/use-tax-class-options"
import { useItemCategoryOptions } from "../item-category-api"
import type {
  ItemCategoryFormCopy,
  ItemCategoryParentPicker,
  ItemCategoryTaxClassPicker,
} from "./item-category-form-types"

/** Builds the localized strings for the create or update form. */
export function useItemCategoryFormCopy(
  mode: "create" | "update"
): ItemCategoryFormCopy {
  const { t } = useTranslation("item-category")

  return {
    validation: {
      nameRequired: t("validation.nameRequired"),
    },
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
    },
    categoryDescription: {
      label: t("fields.description.label"),
      placeholder: t("fields.description.placeholder"),
    },
    parent: {
      label: t("fields.parent.label"),
      placeholder: t("fields.parent.placeholder"),
    },
    taxClass: {
      label: t("fields.taxClass.label"),
      placeholder: t("fields.taxClass.placeholder"),
    },
    isActive: {
      label: t("fields.isActive.label"),
      description: t("fields.isActive.description"),
    },
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}

/** Async combobox pieces for the parent picker (lazy: nothing is fetched until it opens). */
export function useItemCategoryParentPicker(
  orgId: string,
  initialOption?: { id: string; name: string } | null
): ItemCategoryParentPicker {
  return {
    copy: useAsyncComboboxCopy(),
    source: useItemCategoryOptions(orgId),
    initialOption,
  }
}

/** Async combobox pieces for the tax-class picker (#1654). */
export function useItemCategoryTaxClassPicker(
  orgId: string,
  initialOption?: { id: string; name: string } | null
): ItemCategoryTaxClassPicker {
  return {
    copy: useAsyncComboboxCopy(),
    source: useTaxClassOptions(orgId),
    initialOption,
  }
}
