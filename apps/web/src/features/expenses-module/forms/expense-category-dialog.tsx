import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { CreateExpenseCategory } from "./create-expense-category.js"

export interface ExpenseCategoryDialogProps {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (expenseCategoryId: string) => void
}

export function ExpenseCategoryDialog({
  orgId,
  open,
  onOpenChange,
  onSuccess,
}: ExpenseCategoryDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("category.create.title")}</DialogTitle>
        </DialogHeader>
        <CreateExpenseCategory
          orgId={orgId}
          onSuccess={(expenseCategoryId) => {
            onOpenChange(false)
            onSuccess?.(expenseCategoryId)
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
