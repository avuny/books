import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { useDisburseExpenseLoanMutation } from "../expenses-api.js"
import { PayoutForm } from "./payout-form.js"
import {
  getPayoutDefaults,
  toPayoutInput,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import { usePayoutFormCopy } from "./use-payout-form-copy.js"

export interface DisburseExpenseLoanDialogProps {
  orgId: string
  expenseLoanId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Disburse an approved loan (CASH / BANK); the schedule is derived at approval. */
export function DisburseExpenseLoanDialog({
  orgId,
  expenseLoanId,
  open,
  onOpenChange,
  onSuccess,
}: DisburseExpenseLoanDialogProps) {
  const { t } = useTranslation("expenses")
  const copy = usePayoutFormCopy(t("loan.disburse.submit"), t("loan.disburse.submitting"))
  const [serverError, setServerError] = useState<string | null>(null)
  const disburse = useDisburseExpenseLoanMutation(orgId)

  async function handleSubmit(values: PayoutFormValues) {
    setServerError(null)
    try {
      await disburse.mutateAsync({
        orgId,
        expenseLoanId,
        data: toPayoutInput(values),
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("loan.disburse.failed"),
        }),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("loan.disburse.title")}</DialogTitle>
        </DialogHeader>
        <PayoutForm
          copy={copy}
          defaultValues={getPayoutDefaults()}
          serverError={serverError}
          isSubmitting={disburse.isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
