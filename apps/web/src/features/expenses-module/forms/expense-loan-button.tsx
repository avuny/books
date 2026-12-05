import { Plus } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExpenseLoanDialog } from "./expense-loan-dialog.js"

export interface ExpenseLoanButtonProps {
  orgId: string
  disabled?: boolean
}

export function ExpenseLoanButton({
  orgId,
  disabled = false,
}: ExpenseLoanButtonProps) {
  const { t } = useTranslation("expenses")
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={disabled}>
        <Plus className="size-4" />
        {t("loan.create.button")}
      </Button>
      <ExpenseLoanDialog orgId={orgId} open={open} onOpenChange={setOpen} />
    </>
  )
}
