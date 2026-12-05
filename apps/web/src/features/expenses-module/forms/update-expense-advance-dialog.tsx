import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ExpenseAdvanceDto } from "../types.js"
import { UpdateExpenseAdvance } from "./update-expense-advance.js"

export interface UpdateExpenseAdvanceDialogProps {
  orgId: string
  advance: ExpenseAdvanceDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Edit dialog for a DRAFT advance. */
export function UpdateExpenseAdvanceDialog({
  orgId,
  advance,
  open,
  onOpenChange,
  onSuccess,
}: UpdateExpenseAdvanceDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("advance.update.title")}</DialogTitle>
        </DialogHeader>
        <UpdateExpenseAdvance
          orgId={orgId}
          advance={advance}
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
