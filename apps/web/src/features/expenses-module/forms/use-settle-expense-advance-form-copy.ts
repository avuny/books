import { useTranslation } from "react-i18next"

import { expensesValidationCopy } from "./expenses-form-validation.js"

import type { SettleExpenseAdvanceFormCopy } from "./settle-expense-advance-form-types.js"

/** Settle form copy. */
export function useSettleExpenseAdvanceFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  formDescription: string,
): SettleExpenseAdvanceFormCopy {
  const { t } = useTranslation("expenses")
  return {
    title,
    validation: expensesValidationCopy(t),
    formDescription,
    amount: {
      label: t("advance.settle.amount"),
      placeholder: t("form.amountPlaceholder"),
      required: true,
    },
    categoryId: {
      label: t("form.category"),
      placeholder: t("form.categoryPlaceholder"),
      required: true,
    },
    expenseDate: {
      label: t("form.expenseDate"),
      placeholder: t("form.expenseDatePlaceholder"),
      required: true,
    },
    description: {
      label: t("form.description"),
      placeholder: t("form.descriptionPlaceholder"),
      required: true,
    },
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
    invalidMoney: t("form.invalidMoney"),
  }
}
