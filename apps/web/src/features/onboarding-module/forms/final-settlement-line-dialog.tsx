import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { FinalSettlementLineDto } from "../types.js"
import { CreateFinalSettlementLine } from "./create-final-settlement-line.js"
import { UpdateFinalSettlementLine } from "./update-final-settlement-line.js"

export type FinalSettlementLineDialogProps = {
  orgId: string
  settlementId: string
  lineId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (line: FinalSettlementLineDto) => void
}

export function FinalSettlementLineDialog({
  orgId,
  settlementId,
  lineId,
  open,
  onOpenChange,
  onSuccess,
}: FinalSettlementLineDialogProps) {
  const { t } = useTranslation("onboarding")
  const mode = lineId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (line: FinalSettlementLineDto) => {
    close()
    onSuccess?.(line)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`finalSettlementLine.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`finalSettlementLine.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {lineId ? (
          <UpdateFinalSettlementLine
            key={lineId}
            orgId={orgId}
            settlementId={settlementId}
            lineId={lineId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateFinalSettlementLine
            orgId={orgId}
            settlementId={settlementId}
            onSuccess={handleSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
