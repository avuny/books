import { useTranslation } from "react-i18next"

import { expensesValidationCopy } from "./expenses-form-validation.js"

import type { ExpenseCategoryFormCopy } from "./expense-category-form-types.js"

/** Category form copy. */
export function useExpenseCategoryFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  description: string,
): ExpenseCategoryFormCopy {
  const { t } = useTranslation("expenses")
  return {
    title,
    validation: expensesValidationCopy(t),
    description,
    code: {
      label: t("category.form.code"),
      placeholder: t("category.form.codePlaceholder"),
      required: true,
    },
    nameEn: {
      label: t("category.form.nameEn"),
      placeholder: t("category.form.nameEnPlaceholder"),
      required: true,
    },
    nameAr: {
      label: t("category.form.nameAr"),
      placeholder: t("category.form.nameArPlaceholder"),
      required: true,
    },
    descriptionEn: {
      label: t("category.form.descriptionEn"),
      placeholder: t("category.form.descriptionEnPlaceholder"),
    },
    descriptionAr: {
      label: t("category.form.descriptionAr"),
      placeholder: t("category.form.descriptionArPlaceholder"),
    },
    expenseMappingKey: {
      label: t("category.form.expenseMappingKey"),
      placeholder: t("category.form.expenseMappingKeyPlaceholder"),
    },
    requiresReceipt: {
      label: t("category.form.requiresReceipt"),
      placeholder: t("category.form.requiresReceiptPlaceholder"),
      required: true,
    },
    requiresReceiptYes: t("category.form.requiresReceiptYes"),
    requiresReceiptNo: t("category.form.requiresReceiptNo"),
    approvalThreshold: {
      label: t("category.form.approvalThreshold"),
      placeholder: t("category.form.approvalThresholdPlaceholder"),
    },
    status: {
      label: t("category.form.status"),
      placeholder: t("category.form.statusPlaceholder"),
      required: true,
    },
    statusDraft: t("labels.categoryStatuses.DRAFT"),
    statusActive: t("labels.categoryStatuses.ACTIVE"),
    statusInactive: t("labels.categoryStatuses.INACTIVE"),
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
    invalidMoney: t("form.invalidMoney"),
  }
}
