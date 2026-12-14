import { Plus } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExpenseAdvanceDialog } from "./expense-advance-dialog.js"

export interface ExpenseAdvanceButtonProps {
  orgId: string
  disabled?: boolean
}

export function ExpenseAdvanceButton({
  orgId,
  disabled = false,
}: ExpenseAdvanceButtonProps) {
  const { t } = useTranslation("expenses")
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={disabled}>
        <Plus className="size-4" />
        {t("advance.create.button")}
      </Button>
      <ExpenseAdvanceDialog
        orgId={orgId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}
