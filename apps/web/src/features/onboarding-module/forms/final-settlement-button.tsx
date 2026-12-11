import { useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { FinalSettlementDto } from "../types.js"
import { FinalSettlementDialog } from "./final-settlement-dialog.js"

export type FinalSettlementButtonProps = {
  orgId: string
  className?: string
  onSuccess?: (settlement: FinalSettlementDto) => void
}

export function FinalSettlementButton({
  orgId,
  className,
  onSuccess,
}: FinalSettlementButtonProps) {
  const { t } = useTranslation("onboarding")
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="default"
        className={className}
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden />
        {t("actions.create")}
      </Button>

      <FinalSettlementDialog
        orgId={orgId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
