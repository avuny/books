import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import {
  normalizeExpenseClaim,
  useCreateExpenseClaimMutation,
} from "../expenses-api.js"
import {
  buildExpenseClaimPayload,
  getCreateExpenseClaimDefaults,
  type ExpenseClaimFormValues,
} from "./expense-claim-form-schema.js"
import { ExpenseClaimForm } from "./expense-claim-form.js"
import { useExpenseClaimFormCopy } from "./use-expense-claim-form-copy.js"

export interface CreateExpenseClaimProps {
  orgId: string
  onSuccess?: (expenseClaimId: string) => void
  onCancel?: () => void
}

export function CreateExpenseClaim({
  orgId,
  onSuccess,
  onCancel,
}: CreateExpenseClaimProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseClaimFormCopy(
    t("create.submit"),
    t("create.submitting"),
    t("create.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateExpenseClaimMutation(orgId)

  async function handleSubmit(values: ExpenseClaimFormValues) {
    setServerError(null)
    const built = buildExpenseClaimPayload(values, false)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      const response = await create.mutateAsync({ orgId, data: built.data })
      onSuccess?.(normalizeExpenseClaim(response.data).id)
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("create.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseClaimForm
      orgId={orgId}
      copy={copy}
      defaultValues={getCreateExpenseClaimDefaults()}
      serverError={serverError}
      isSubmitting={create.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
