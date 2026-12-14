import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { AttendanceCorrectionDto } from "../types.js"
import { DecideCorrection } from "./decide-correction.js"

export type DecideCorrectionDialogProps = {
  orgId: string
  correctionId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (correction: AttendanceCorrectionDto) => void
}

export function DecideCorrectionDialog({
  orgId,
  correctionId,
  open,
  onOpenChange,
  onSuccess,
}: DecideCorrectionDialogProps) {
  const { t } = useTranslation("attendance")
  const close = () => onOpenChange(false)

  const handleSuccess = (correction: AttendanceCorrectionDto) => {
    close()
    onSuccess?.(correction)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("correction.decide.title")}</DialogTitle>
          <DialogDescription>
            {t("correction.decide.description")}
          </DialogDescription>
        </DialogHeader>

        <DecideCorrection
          orgId={orgId}
          correctionId={correctionId}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  )
}
