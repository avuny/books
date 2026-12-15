import { useTranslation } from "react-i18next"

import { expensesValidationCopy } from "./expenses-form-validation.js"

import type { ExpenseClaimFormCopy } from "./expense-claim-form-types.js"

/** Claim form copy, including the translated validation messages. */
export function useExpenseClaimFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  description: string,
): ExpenseClaimFormCopy {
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
    currency: {
      label: t("form.currency"),
      placeholder: t("form.currencyPlaceholder"),
      required: true,
    },
    lines: {
      title: t("form.lines"),
      addLine: t("form.addLine"),
      removeLine: t("form.removeLine"),
      noLines: t("form.noLines"),
      total: t("form.total"),
    },
    line: {
      category: {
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
      amount: {
        label: t("form.amount"),
        placeholder: t("form.amountPlaceholder"),
        required: true,
      },
    },
    note: {
      label: t("form.note"),
      placeholder: t("form.notePlaceholder"),
    },
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
    invalidMoney: t("form.invalidMoney"),
  }
}
