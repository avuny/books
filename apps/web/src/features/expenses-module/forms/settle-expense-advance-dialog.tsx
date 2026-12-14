import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { useSettleExpenseAdvanceMutation } from "../expenses-api.js"
import type { ExpenseAdvanceDto } from "../types.js"
import { SettleExpenseAdvanceForm } from "./settle-expense-advance-form.js"
import {
  buildSettleExpenseAdvancePayload,
  getSettleExpenseAdvanceDefaults,
  type SettleExpenseAdvanceFormValues,
} from "./settle-expense-advance-form-schema.js"
import { useSettleExpenseAdvanceFormCopy } from "./use-settle-expense-advance-form-copy.js"

export interface SettleExpenseAdvanceDialogProps {
  orgId: string
  advance: ExpenseAdvanceDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Settle part or all of a given advance against an expense category. */
export function SettleExpenseAdvanceDialog({
  orgId,
  advance,
  open,
  onOpenChange,
  onSuccess,
}: SettleExpenseAdvanceDialogProps) {
  const { t } = useTranslation("expenses")
  const copy = useSettleExpenseAdvanceFormCopy(
    t("advance.settle.submit"),
    t("advance.settle.submitting"),
    t("advance.settle.title"),
    t("settle.description"),
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const settle = useSettleExpenseAdvanceMutation(orgId)

  async function handleSubmit(values: SettleExpenseAdvanceFormValues) {
    setServerError(null)
    const built = buildSettleExpenseAdvancePayload(values)
    if (!built.ok) {
      setServerError(copy.invalidMoney)
      return
    }
    try {
      await settle.mutateAsync({
        orgId,
        expenseAdvanceId: advance.id,
        data: built.data,
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("advance.settle.failed"),
        }),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("advance.settle.title")}</DialogTitle>
          <DialogDescription>{t("settle.description")}</DialogDescription>
        </DialogHeader>
        <SettleExpenseAdvanceForm
          orgId={orgId}
          copy={copy}
          defaultValues={getSettleExpenseAdvanceDefaults(advance.currency)}
          serverError={serverError}
          isSubmitting={settle.isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
