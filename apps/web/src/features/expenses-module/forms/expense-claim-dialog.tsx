import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { CreateExpenseClaim } from "./create-expense-claim.js"

export interface ExpenseClaimDialogProps {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (expenseClaimId: string) => void
}

export function ExpenseClaimDialog({
  orgId,
  open,
  onOpenChange,
  onSuccess,
}: ExpenseClaimDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("create.title")}</DialogTitle>
        </DialogHeader>
        <CreateExpenseClaim
          orgId={orgId}
          onSuccess={(expenseClaimId) => {
            onOpenChange(false)
            onSuccess?.(expenseClaimId)
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
