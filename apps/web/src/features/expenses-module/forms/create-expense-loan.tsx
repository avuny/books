import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import {
  normalizeExpenseLoan,
  useCreateExpenseLoanMutation,
} from "../expenses-api.js"
import {
  buildExpenseLoanPayload,
  getCreateExpenseLoanDefaults,
  type ExpenseLoanFormValues,
} from "./expense-loan-form-schema.js"
import { ExpenseLoanForm } from "./expense-loan-form.js"
import { useExpenseLoanFormCopy } from "./use-expense-loan-form-copy.js"

export interface CreateExpenseLoanProps {
  orgId: string
  onSuccess?: (expenseLoanId: string) => void
  onCancel?: () => void
}

export function CreateExpenseLoan({
  orgId,
  onSuccess,
  onCancel,
}: CreateExpenseLoanProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseLoanFormCopy(
    t("loan.create.submit"),
    t("loan.create.submitting"),
    t("loan.create.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateExpenseLoanMutation(orgId)

  async function handleSubmit(values: ExpenseLoanFormValues) {
    setServerError(null)
    const built = buildExpenseLoanPayload(values, false)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      const response = await create.mutateAsync({ orgId, data: built.data })
      onSuccess?.(normalizeExpenseLoan(response.data).id)
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("loan.create.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseLoanForm
      orgId={orgId}
      copy={copy}
      defaultValues={getCreateExpenseLoanDefaults()}
      serverError={serverError}
      isSubmitting={create.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
