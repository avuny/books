import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { FinalSettlementDto } from "../types.js"
import { CreateFinalSettlement } from "./create-final-settlement.js"

export type FinalSettlementDialogProps = {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (settlement: FinalSettlementDto) => void
}

export function FinalSettlementDialog({
  orgId,
  open,
  onOpenChange,
  onSuccess,
}: FinalSettlementDialogProps) {
  const { t } = useTranslation("onboarding")
  const close = () => onOpenChange(false)

  const handleSuccess = (settlement: FinalSettlementDto) => {
    close()
    onSuccess?.(settlement)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("finalSettlement.create.title")}</DialogTitle>
          <DialogDescription>
            {t("finalSettlement.create.description")}
          </DialogDescription>
        </DialogHeader>

        <CreateFinalSettlement orgId={orgId} onSuccess={handleSuccess} />
      </DialogContent>
    </Dialog>
  )
}
