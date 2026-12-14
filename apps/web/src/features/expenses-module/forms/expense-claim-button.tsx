import { Plus } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExpenseClaimDialog } from "./expense-claim-dialog.js"

export interface ExpenseClaimButtonProps {
  orgId: string
  disabled?: boolean
}

export function ExpenseClaimButton({
  orgId,
  disabled = false,
}: ExpenseClaimButtonProps) {
  const { t } = useTranslation("expenses")
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={disabled}>
        <Plus className="size-4" />
        {t("create.button")}
      </Button>
      <ExpenseClaimDialog
        orgId={orgId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}
