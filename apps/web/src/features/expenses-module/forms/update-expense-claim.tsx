import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import { useUpdateExpenseClaimMutation } from "../expenses-api.js"
import { useEmployeeNames } from "../../employee-module/employee-api.js"
import type { ExpenseClaimDto } from "../types.js"
import {
  buildExpenseClaimPayload,
  getUpdateExpenseClaimDefaults,
  type ExpenseClaimFormValues,
} from "./expense-claim-form-schema.js"
import { ExpenseClaimForm } from "./expense-claim-form.js"
import { useExpenseClaimFormCopy } from "./use-expense-claim-form-copy.js"

export interface UpdateExpenseClaimProps {
  orgId: string
  claim: ExpenseClaimDto
  onSuccess?: () => void
  onCancel?: () => void
}

export function UpdateExpenseClaim({
  orgId,
  claim,
  onSuccess,
  onCancel,
}: UpdateExpenseClaimProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseClaimFormCopy(
    t("update.submit"),
    t("update.submitting"),
    t("update.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const { getEmployeeName } = useEmployeeNames(orgId)
  const update = useUpdateExpenseClaimMutation(orgId)

  async function handleSubmit(values: ExpenseClaimFormValues) {
    setServerError(null)
    const built = buildExpenseClaimPayload(values, true)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      await update.mutateAsync({
        orgId,
        expenseClaimId: claim.id,
        data: built.data,
      })
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("update.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseClaimForm
      orgId={orgId}
      employeeInitialOption={{
        id: claim.employeeId,
        name: getEmployeeName(claim.employeeId) ?? claim.employeeId,
      }}
      copy={copy}
      defaultValues={getUpdateExpenseClaimDefaults(claim)}
      serverError={serverError}
      isSubmitting={update.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
