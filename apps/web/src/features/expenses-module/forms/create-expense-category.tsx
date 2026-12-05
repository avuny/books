import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"

import {
  normalizeExpenseCategory,
  useCreateExpenseCategoryMutation,
} from "../expenses-api.js"
import {
  buildExpenseCategoryPayload,
  getCreateExpenseCategoryDefaults,
  type ExpenseCategoryFormValues,
} from "./expense-category-form-schema.js"
import { ExpenseCategoryForm } from "./expense-category-form.js"
import { useExpenseCategoryFormCopy } from "./use-expense-category-form-copy.js"

export interface CreateExpenseCategoryProps {
  orgId: string
  onSuccess?: (expenseCategoryId: string) => void
  onCancel?: () => void
}

export function CreateExpenseCategory({
  orgId,
  onSuccess,
  onCancel,
}: CreateExpenseCategoryProps) {
  const { t } = useTranslation("expenses")
  const copy = useExpenseCategoryFormCopy(
    t("category.create.submit"),
    t("category.create.submitting"),
    t("category.create.title"),
    "",
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateExpenseCategoryMutation(orgId)

  async function handleSubmit(values: ExpenseCategoryFormValues) {
    setServerError(null)
    const built = buildExpenseCategoryPayload(values, false)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      const response = await create.mutateAsync({ orgId, data: built.data })
      onSuccess?.(normalizeExpenseCategory(response.data).id)
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("category.create.failed"),
        }),
      )
    }
  }

  return (
    <ExpenseCategoryForm
      copy={copy}
      defaultValues={getCreateExpenseCategoryDefaults()}
      serverError={serverError}
      isSubmitting={create.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
    />
  )
}
