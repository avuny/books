import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError, resolveErrorMessage } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import {
  useDecideExpenseAdvanceMutation,
  useDecideExpenseClaimMutation,
  useDecideExpenseLoanMutation,
} from "../expenses-api.js"
import { DecideExpenseForm } from "./decide-expense-form.js"
import {
  getDecideExpenseDefaults,
  type DecideExpenseFormValues,
} from "./decide-expense-form-schema.js"
import { useDecideExpenseFormCopy } from "./use-decide-expense-form-copy.js"

export type DecideExpenseKind = "claim" | "advance" | "loan"

export interface DecideExpenseDialogProps {
  orgId: string
  kind: DecideExpenseKind
  /** Claim, advance or loan id, matching `kind`. */
  documentId: string
  decision: "APPROVED" | "REJECTED"
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/**
 * Approve / reject dialog for a claim, advance or loan. Any approve-holder
 * except the requester decides (no manager chain in v1); a self-approval
 * is refused by the server and the message shows in the dialog.
 */
export function DecideExpenseDialog({
  orgId,
  kind,
  documentId,
  decision,
  open,
  onOpenChange,
  onSuccess,
}: DecideExpenseDialogProps) {
  const { t } = useTranslation("expenses")
  const copy = useDecideExpenseFormCopy(
    decision === "APPROVED"
      ? t("decide.approveSubmit")
      : t("decide.rejectSubmit"),
    t("decide.submitting"),
    decision === "APPROVED"
      ? t("decide.approveTitle")
      : t("decide.rejectTitle"),
    ""
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const decideClaim = useDecideExpenseClaimMutation(orgId)
  const decideAdvance = useDecideExpenseAdvanceMutation(orgId)
  const decideLoan = useDecideExpenseLoanMutation(orgId)
  const isPending =
    decideClaim.isPending || decideAdvance.isPending || decideLoan.isPending

  async function handleSubmit(values: DecideExpenseFormValues) {
    setServerError(null)
    const data = {
      decision: values.decision,
      note: values.note?.trim() ? values.note.trim() : undefined,
    }
    try {
      if (kind === "claim") {
        await decideClaim.mutateAsync({
          orgId,
          expenseClaimId: documentId,
          data,
        })
      } else if (kind === "advance") {
        await decideAdvance.mutateAsync({
          orgId,
          expenseAdvanceId: documentId,
          data,
        })
      } else {
        await decideLoan.mutateAsync({
          orgId,
          expenseLoanId: documentId,
          data,
        })
      }
      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      setServerError(
        resolveErrorMessage(parseApiError(error), {
          fallback: t("decide.failed"),
        })
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>
            {decision === "APPROVED"
              ? t("decide.approveTitle")
              : t("decide.rejectTitle")}
          </DialogTitle>
        </DialogHeader>
        <DecideExpenseForm
          copy={copy}
          defaultValues={getDecideExpenseDefaults(decision)}
          serverError={serverError}
          isSubmitting={isPending}
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
