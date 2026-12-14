import { useTranslation } from "react-i18next"

import type { ExpenseLoanFormCopy } from "./expense-loan-form-types.js"

/** Loan form copy (validation messages are English literals in the schema). */
export function useExpenseLoanFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  description: string,
): ExpenseLoanFormCopy {
  const { t } = useTranslation("expenses")
  return {
    title,
    description,
    employeeId: {
      label: t("form.employeeId"),
      placeholder: t("form.employeeIdPlaceholder"),
      required: true,
    },
    principal: {
      label: t("loan.form.principal"),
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
    installmentCount: {
      label: t("loan.form.installmentCount"),
      placeholder: t("loan.form.installmentCountPlaceholder"),
      required: true,
    },
    firstDueDate: {
      label: t("loan.form.firstDueDate"),
      placeholder: t("loan.form.firstDueDatePlaceholder"),
      required: true,
    },
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
    invalidMoney: t("form.invalidMoney"),
  }
}
