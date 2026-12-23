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

import { useReimburseExpenseClaimMutation } from "../expenses-api.js"
import { PayoutForm } from "./payout-form.js"
import {
  getPayoutDefaults,
  toPayoutInput,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import { usePayoutFormCopy } from "./use-payout-form-copy.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { usePaymentAccountOptions } from "../../lib/options/use-payment-account-options-source.js"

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
  const copy = usePayoutFormCopy(
    t("reimburse.submit"),
    t("reimburse.submitting"),
    t("reimburse.title"),
    t("reimburse.description"),
  )
  // #2049: the payout picks the ledger account the money moves through.
  const paymentAccountSource = usePaymentAccountOptions(orgId)
  const paymentAccountCombobox = useAsyncComboboxCopy()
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
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("reimburse.title")}</DialogTitle>
          <DialogDescription>{t("reimburse.description")}</DialogDescription>
        </DialogHeader>
        <PayoutForm
          copy={copy}
          defaultValues={getPayoutDefaults()}
          serverError={serverError}
          isSubmitting={reimburse.isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          paymentAccountSource={paymentAccountSource}
          paymentAccountCombobox={paymentAccountCombobox}
        />
      </DialogContent>
    </Dialog>
  )
}
