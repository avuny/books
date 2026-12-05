import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import { useUpdateExpenseCategoryMutation } from "../expenses-api.js"
import type { ExpenseCategoryDto } from "../types.js"
import {
  buildExpenseCategoryPayload,
  getUpdateExpenseCategoryDefaults,
  type ExpenseCategoryFormValues,
} from "./expense-category-form-schema.js"
import { ExpenseCategoryForm } from "./expense-category-form.js"
import { useExpenseCategoryFormCopy } from "./use-expense-category-form-copy.js"

export interface UpdateExpenseCategoryProps {
  orgId: string
  category: ExpenseCategoryDto
  onSuccess?: () => void
  onCancel?: () => void
}

export function UpdateExpenseCategory({
  orgId,
  category,
  onSuccess,
  onCancel,
}: UpdateExpenseCategoryProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseCategoryFormCopy(
    t("category.update.submit"),
    t("category.update.submitting"),
    t("category.update.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const update = useUpdateExpenseCategoryMutation(orgId)

  async function handleSubmit(values: ExpenseCategoryFormValues) {
    setServerError(null)
    const built = buildExpenseCategoryPayload(values, true)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      await update.mutateAsync({
        orgId,
        expenseCategoryId: category.id,
        data: built.data,
      })
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("category.update.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseCategoryForm
      copy={copy}
      defaultValues={getUpdateExpenseCategoryDefaults(category)}
      serverError={serverError}
      isSubmitting={update.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      showStatus
    />
  )
}
