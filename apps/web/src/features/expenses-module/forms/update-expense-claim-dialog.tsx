import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ExpenseClaimDto } from "../types.js"
import { UpdateExpenseClaim } from "./update-expense-claim.js"

export interface UpdateExpenseClaimDialogProps {
  orgId: string
  claim: ExpenseClaimDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Edit dialog for a DRAFT claim (lines are replaced wholesale). */
export function UpdateExpenseClaimDialog({
  orgId,
  claim,
  open,
  onOpenChange,
  onSuccess,
}: UpdateExpenseClaimDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("update.title")}</DialogTitle>
        </DialogHeader>
        <UpdateExpenseClaim
          orgId={orgId}
          claim={claim}
          onSuccess={() => {
            onOpenChange(false)
            onSuccess?.()
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
