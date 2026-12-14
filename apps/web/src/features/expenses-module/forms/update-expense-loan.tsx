import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import { useUpdateExpenseLoanMutation } from "../expenses-api.js"
import { useEmployeeNames } from "../../employee-module/employee-api.js"
import type { ExpenseLoanDto } from "../types.js"
import {
  buildExpenseLoanPayload,
  getUpdateExpenseLoanDefaults,
  type ExpenseLoanFormValues,
} from "./expense-loan-form-schema.js"
import { ExpenseLoanForm } from "./expense-loan-form.js"
import { useExpenseLoanFormCopy } from "./use-expense-loan-form-copy.js"

export interface UpdateExpenseLoanProps {
  orgId: string
  loan: ExpenseLoanDto
  onSuccess?: () => void
  onCancel?: () => void
}

export function UpdateExpenseLoan({
  orgId,
  loan,
  onSuccess,
  onCancel,
}: UpdateExpenseLoanProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseLoanFormCopy(
    t("loan.update.submit"),
    t("loan.update.submitting"),
    t("loan.update.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const { getEmployeeName } = useEmployeeNames(orgId)
  const update = useUpdateExpenseLoanMutation(orgId)

  async function handleSubmit(values: ExpenseLoanFormValues) {
    setServerError(null)
    const built = buildExpenseLoanPayload(values, true)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      await update.mutateAsync({
        orgId,
        expenseLoanId: loan.id,
        data: built.data,
      })
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("loan.update.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseLoanForm
      orgId={orgId}
      employeeInitialOption={{
        id: loan.employeeId,
        name: getEmployeeName(loan.employeeId) ?? loan.employeeId,
      }}
      copy={copy}
      defaultValues={getUpdateExpenseLoanDefaults(loan)}
      serverError={serverError}
      isSubmitting={update.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
