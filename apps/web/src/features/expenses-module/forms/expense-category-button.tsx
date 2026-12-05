import { Plus } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExpenseCategoryDialog } from "./expense-category-dialog.js"

export interface ExpenseCategoryButtonProps {
  orgId: string
  disabled?: boolean
}

export function ExpenseCategoryButton({
  orgId,
  disabled = false,
}: ExpenseCategoryButtonProps) {
  const { t } = useTranslation("expenses")
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={disabled}>
        <Plus className="size-4" />
        {t("category.create.button")}
      </Button>
      <ExpenseCategoryDialog
        orgId={orgId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}
