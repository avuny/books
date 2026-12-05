import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ExpenseCategoryDto } from "../types.js"
import { UpdateExpenseCategory } from "./update-expense-category.js"

export interface UpdateExpenseCategoryDialogProps {
  orgId: string
  category: ExpenseCategoryDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/** Edit dialog for a category (status changes ride the same PATCH). */
export function UpdateExpenseCategoryDialog({
  orgId,
  category,
  open,
  onOpenChange,
  onSuccess,
}: UpdateExpenseCategoryDialogProps) {
  const { t } = useTranslation("expenses")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("category.update.title")}</DialogTitle>
        </DialogHeader>
        <UpdateExpenseCategory
          orgId={orgId}
          category={category}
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
