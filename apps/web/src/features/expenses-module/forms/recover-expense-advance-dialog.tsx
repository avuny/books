import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { useRecoverExpenseAdvanceMutation } from "../expenses-api.js"
import { PayoutForm } from "./payout-form.js"
import {
  getPayoutDefaults,
  toPayoutInput,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import { usePayoutFormCopy } from "./use-payout-form-copy.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { usePaymentAccountOptions } from "../../lib/options/use-payment-account-options-source.js"

export interface RecoverExpenseAdvanceDialogProps {
  orgId: string
  expenseAdvanceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/**
 * Recover a given advance standalone (D-EXP-3; accounting owner to
 * confirm). CASH / BANK.
 */
export function RecoverExpenseAdvanceDialog({
  orgId,
  expenseAdvanceId,
  open,
  onOpenChange,
  onSuccess,
}: RecoverExpenseAdvanceDialogProps) {
  const { t } = useTranslation("expenses")
  const copy = usePayoutFormCopy(
    t("advance.recover.submit"),
    t("advance.recover.submitting"),
    t("advance.recover.title"),
    "",
  )
  // #2049: the payout picks the ledger account the money moves through.
  const paymentAccountSource = usePaymentAccountOptions(orgId)
  const paymentAccountCombobox = useAsyncComboboxCopy()
  const [serverError, setServerError] = useState<string | null>(null)
  const recover = useRecoverExpenseAdvanceMutation(orgId)

  async function handleSubmit(values: PayoutFormValues) {
    setServerError(null)
    try {
      await recover.mutateAsync({
        orgId,
        expenseAdvanceId,
        data: toPayoutInput(values),
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("advance.recover.failed"),
        }),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("advance.recover.title")}</DialogTitle>
        </DialogHeader>
        <PayoutForm
          copy={copy}
          defaultValues={getPayoutDefaults()}
          serverError={serverError}
          isSubmitting={recover.isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          paymentAccountSource={paymentAccountSource}
          paymentAccountCombobox={paymentAccountCombobox}
        />
      </DialogContent>
    </Dialog>
  )
}
