import { useTranslation } from "react-i18next"

import { expensesValidationCopy } from "./expenses-form-validation.js"

import type { PayoutFormCopy } from "./payout-form-types.js"

/** Payout form copy. */
export function usePayoutFormCopy(
  submitLabel: string,
  submittingLabel: string,
  title: string,
  description: string,
): PayoutFormCopy {
  const { t } = useTranslation("expenses")
  return {
    title,
    validation: expensesValidationCopy(t),
    description,
    method: {
      label: t("payout.method"),
      placeholder: t("payout.methodPlaceholder"),
      required: true,
    },
    cashOption: t("labels.payoutMethods.CASH"),
    bankOption: t("labels.payoutMethods.BANK"),
    paymentAccountId: {
      label: t("payout.paymentAccountId"),
      placeholder: t("payout.paymentAccountIdPlaceholder"),
    },
    submitLabel,
    submittingLabel,
    cancelLabel: t("actions.cancel"),
  }
}
