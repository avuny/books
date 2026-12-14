import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { CreateExpenseLoan } from "./create-expense-loan.js"

export interface ExpenseLoanDialogProps {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (expenseLoanId: string) => void
}

export function ExpenseLoanDialog({
  orgId,
  open,
  onOpenChange,
  onSuccess,
}: ExpenseLoanDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("loan.create.title")}</DialogTitle>
        </DialogHeader>
        <CreateExpenseLoan
          orgId={orgId}
          onSuccess={(expenseLoanId) => {
            onOpenChange(false)
            onSuccess?.(expenseLoanId)
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
