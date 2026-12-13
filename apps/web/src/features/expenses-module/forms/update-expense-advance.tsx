import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import { useUpdateExpenseAdvanceMutation } from "../expenses-api.js"
import { useEmployeeNames } from "../../employee-module/employee-api.js"
import type { ExpenseAdvanceDto } from "../types.js"
import {
  buildExpenseAdvancePayload,
  getUpdateExpenseAdvanceDefaults,
  type ExpenseAdvanceFormValues,
} from "./expense-advance-form-schema.js"
import { ExpenseAdvanceForm } from "./expense-advance-form.js"
import { useExpenseAdvanceFormCopy } from "./use-expense-advance-form-copy.js"

export interface UpdateExpenseAdvanceProps {
  orgId: string
  advance: ExpenseAdvanceDto
  onSuccess?: () => void
  onCancel?: () => void
}

export function UpdateExpenseAdvance({
  orgId,
  advance,
  onSuccess,
  onCancel,
}: UpdateExpenseAdvanceProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseAdvanceFormCopy(
    t("advance.update.submit"),
    t("advance.update.submitting"),
    t("advance.update.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const { getEmployeeName } = useEmployeeNames(orgId)
  const update = useUpdateExpenseAdvanceMutation(orgId)

  async function handleSubmit(values: ExpenseAdvanceFormValues) {
    setServerError(null)
    const built = buildExpenseAdvancePayload(values, true)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      await update.mutateAsync({
        orgId,
        expenseAdvanceId: advance.id,
        data: built.data,
      })
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("advance.update.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseAdvanceForm
      orgId={orgId}
      employeeInitialOption={{
        id: advance.employeeId,
        name: getEmployeeName(advance.employeeId) ?? advance.employeeId,
      }}
      copy={copy}
      defaultValues={getUpdateExpenseAdvanceDefaults(advance)}
      serverError={serverError}
      isSubmitting={update.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
