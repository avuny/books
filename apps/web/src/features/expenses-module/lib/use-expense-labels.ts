import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import type {
  ExpenseAdvanceStatus,
  ExpenseCategoryStatus,
  ExpenseClaimStatus,
  ExpenseLoanInstallmentStatus,
  ExpenseLoanStatus,
  ExpensePayoutMethod,
  ExpenseReimbursementMethod,
} from "../types.js"

export function useExpenseLabels() {
  const { t } = useTranslation("expenses")

  const getClaimStatusLabel = useCallback(
    (status: ExpenseClaimStatus | string) =>
      t(`labels.claimStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getAdvanceStatusLabel = useCallback(
    (status: ExpenseAdvanceStatus | string) =>
      t(`labels.advanceStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getLoanStatusLabel = useCallback(
    (status: ExpenseLoanStatus | string) =>
      t(`labels.loanStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getInstallmentStatusLabel = useCallback(
    (status: ExpenseLoanInstallmentStatus | string) =>
      t(`labels.installmentStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getCategoryStatusLabel = useCallback(
    (status: ExpenseCategoryStatus | string) =>
      t(`labels.categoryStatuses.${status}`, { defaultValue: status }),
    [t],
  )

  const getReimbursementMethodLabel = useCallback(
    (method: ExpenseReimbursementMethod | string) =>
      t(`labels.reimbursementMethods.${method}`, { defaultValue: method }),
    [t],
  )

  const getPayoutMethodLabel = useCallback(
    (method: ExpensePayoutMethod | string) =>
      t(`labels.payoutMethods.${method}`, { defaultValue: method }),
    [t],
  )

  return {
    getClaimStatusLabel,
    getAdvanceStatusLabel,
    getLoanStatusLabel,
    getInstallmentStatusLabel,
    getCategoryStatusLabel,
    getReimbursementMethodLabel,
    getPayoutMethodLabel,
  }
}
