import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { CreateExpenseAdvance } from "./create-expense-advance.js"

export interface ExpenseAdvanceDialogProps {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (expenseAdvanceId: string) => void
}

export function ExpenseAdvanceDialog({
  orgId,
  open,
  onOpenChange,
  onSuccess,
}: ExpenseAdvanceDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("advance.create.title")}</DialogTitle>
        </DialogHeader>
        <CreateExpenseAdvance
          orgId={orgId}
          onSuccess={(expenseAdvanceId) => {
            onOpenChange(false)
            onSuccess?.(expenseAdvanceId)
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
