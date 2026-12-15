import { useTranslation } from "react-i18next"

import { expensesValidationCopy } from "./expenses-form-validation.js"

import type { ExpenseAdvanceFormCopy } from "./expense-advance-form-types.js"

/** Advance form copy. */
export function useExpenseAdvanceFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  description: string,
): ExpenseAdvanceFormCopy {
  const { t } = useTranslation("expenses")
  return {
    title,
    validation: expensesValidationCopy(t),
    description,
    employeeId: {
      label: t("form.employeeId"),
      placeholder: t("form.employeeIdPlaceholder"),
      required: true,
    },
    amount: {
      label: t("form.amount"),
      placeholder: t("form.amountPlaceholder"),
      required: true,
    },
    currency: {
      label: t("form.currency"),
      placeholder: t("form.currencyPlaceholder"),
      required: true,
    },
    purpose: {
      label: t("form.purpose"),
      placeholder: t("form.purposePlaceholder"),
      required: true,
    },
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
    invalidMoney: t("form.invalidMoney"),
  }
}
