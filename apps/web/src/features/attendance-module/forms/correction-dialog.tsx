import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { AttendanceCorrectionDto } from "../types.js"
import { CreateCorrection } from "./create-correction.js"

export type CorrectionDialogProps = {
  orgId: string
  recordId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (correction: AttendanceCorrectionDto) => void
}

export function CorrectionDialog({
  orgId,
  recordId,
  open,
  onOpenChange,
  onSuccess,
}: CorrectionDialogProps) {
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
          <DialogTitle>{t("correction.create.title")}</DialogTitle>
          <DialogDescription>
            {t("correction.create.description")}
          </DialogDescription>
        </DialogHeader>

        <CreateCorrection
          orgId={orgId}
          recordId={recordId}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  )
}
