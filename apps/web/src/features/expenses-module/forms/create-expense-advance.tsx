import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import {
  normalizeExpenseAdvance,
  useCreateExpenseAdvanceMutation,
} from "../expenses-api.js"
import {
  buildExpenseAdvancePayload,
  getCreateExpenseAdvanceDefaults,
  type ExpenseAdvanceFormValues,
} from "./expense-advance-form-schema.js"
import { ExpenseAdvanceForm } from "./expense-advance-form.js"
import { useExpenseAdvanceFormCopy } from "./use-expense-advance-form-copy.js"

export interface CreateExpenseAdvanceProps {
  orgId: string
  onSuccess?: (expenseAdvanceId: string) => void
  onCancel?: () => void
}

export function CreateExpenseAdvance({
  orgId,
  onSuccess,
  onCancel,
}: CreateExpenseAdvanceProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseAdvanceFormCopy(
    t("advance.create.submit"),
    t("advance.create.submitting"),
    t("advance.create.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateExpenseAdvanceMutation(orgId)

  async function handleSubmit(values: ExpenseAdvanceFormValues) {
    setServerError(null)
    const built = buildExpenseAdvancePayload(values, false)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      const response = await create.mutateAsync({ orgId, data: built.data })
      onSuccess?.(normalizeExpenseAdvance(response.data).id)
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("advance.create.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseAdvanceForm
      orgId={orgId}
      copy={copy}
      defaultValues={getCreateExpenseAdvanceDefaults()}
      serverError={serverError}
      isSubmitting={create.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
