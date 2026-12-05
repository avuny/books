import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ExpenseLoanDto } from "../types.js"
import { UpdateExpenseLoan } from "./update-expense-loan.js"

export interface UpdateExpenseLoanDialogProps {
  orgId: string
  loan: ExpenseLoanDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Edit dialog for a DRAFT loan (the schedule is re-derived at approval). */
export function UpdateExpenseLoanDialog({
  orgId,
  loan,
  open,
  onOpenChange,
  onSuccess,
}: UpdateExpenseLoanDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("loan.update.title")}</DialogTitle>
        </DialogHeader>
        <UpdateExpenseLoan
          orgId={orgId}
          loan={loan}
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
