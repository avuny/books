import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { useReimburseExpenseClaimMutation } from "../expenses-api.js"
import { PayoutForm } from "./payout-form.js"
import {
  getPayoutDefaults,
  toPayoutInput,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import { usePayoutFormCopy } from "./use-payout-form-copy.js"

export interface ReimburseExpenseClaimDialogProps {
  orgId: string
  expenseClaimId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/**
 * Reimburse an approved claim (CASH / BANK). PAYROLL is refused by the
 * server until #469 merges (AC4 open item).
 */
export function ReimburseExpenseClaimDialog({
  orgId,
  expenseClaimId,
  open,
  onOpenChange,
  onSuccess,
}: ReimburseExpenseClaimDialogProps) {
  const { t } = useTranslation("expenses")
  const copy = usePayoutFormCopy(t("reimburse.submit"), t("reimburse.submitting"))
  const [serverError, setServerError] = useState<string | null>(null)
  const reimburse = useReimburseExpenseClaimMutation(orgId)

  async function handleSubmit(values: PayoutFormValues) {
    setServerError(null)
    try {
      await reimburse.mutateAsync({
        orgId,
        expenseClaimId,
        data: toPayoutInput(values),
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("reimburse.failed"),
        }),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("reimburse.title")}</DialogTitle>
        </DialogHeader>
        <PayoutForm
          copy={copy}
          defaultValues={getPayoutDefaults()}
          serverError={serverError}
          isSubmitting={reimburse.isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
