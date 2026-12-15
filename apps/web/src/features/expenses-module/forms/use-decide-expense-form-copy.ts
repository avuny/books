import { useTranslation } from "react-i18next"

import { expensesValidationCopy } from "./expenses-form-validation.js"

import type { DecideExpenseFormCopy } from "./decide-expense-form-types.js"

/** Decide form copy. */
export function useDecideExpenseFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  description: string,
): DecideExpenseFormCopy {
  const { t } = useTranslation("expenses")
  return {
    title,
    validation: expensesValidationCopy(t),
    description,
    decision: {
      label: t("decide.decision"),
      placeholder: t("decide.decisionPlaceholder"),
      required: true,
    },
    approveOption: t("actions.approve"),
    rejectOption: t("actions.reject"),
    note: {
      label: t("decide.note"),
      placeholder: t("decide.notePlaceholder"),
    },
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
  }
}
