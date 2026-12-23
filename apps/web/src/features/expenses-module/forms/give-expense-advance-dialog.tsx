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

import { useGiveExpenseAdvanceMutation } from "../expenses-api.js"
import { PayoutForm } from "./payout-form.js"
import {
  getPayoutDefaults,
  toPayoutInput,
  type PayoutFormValues,
} from "./payout-form-schema.js"
import { usePayoutFormCopy } from "./use-payout-form-copy.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { usePaymentAccountOptions } from "../../lib/options/use-payment-account-options-source.js"

export interface GiveExpenseAdvanceDialogProps {
  orgId: string
  expenseAdvanceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Give an approved advance (CASH / BANK). */
export function GiveExpenseAdvanceDialog({
  orgId,
  expenseAdvanceId,
  open,
  onOpenChange,
  onSuccess,
}: GiveExpenseAdvanceDialogProps) {
  const { t } = useTranslation("expenses")
  const copy = usePayoutFormCopy(
    t("advance.give.submit"),
    t("advance.give.submitting"),
    t("advance.give.title"),
    t("give.description"),
  )
  // #2049: the payout picks the ledger account the money moves through.
  const paymentAccountSource = usePaymentAccountOptions(orgId)
  const paymentAccountCombobox = useAsyncComboboxCopy()
  const [serverError, setServerError] = useState<string | null>(null)
  const give = useGiveExpenseAdvanceMutation(orgId)

  async function handleSubmit(values: PayoutFormValues) {
    setServerError(null)
    try {
      await give.mutateAsync({
        orgId,
        expenseAdvanceId,
        data: toPayoutInput(values),
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("advance.give.failed"),
        }),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("advance.give.title")}</DialogTitle>
          <DialogDescription>{t("give.description")}</DialogDescription>
        </DialogHeader>
        <PayoutForm
          copy={copy}
          defaultValues={getPayoutDefaults()}
          serverError={serverError}
          isSubmitting={give.isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          paymentAccountSource={paymentAccountSource}
          paymentAccountCombobox={paymentAccountCombobox}
        />
      </DialogContent>
    </Dialog>
  )
}
