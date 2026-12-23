import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { AttendanceRecordDto } from "../types.js"
import { ClockIn } from "./clock-in.js"

export type ClockInDialogProps = {
  orgId: string
  /** Prefill the employee picker (Today board). Omit for a blank form. */
  initialEmployeeId?: string
  /** Prefill the work date (Today board). Defaults to today. */
  initialWorkDate?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (record: AttendanceRecordDto) => void
}

export function ClockInDialog({
  orgId,
  initialEmployeeId,
  initialWorkDate,
  open,
  onOpenChange,
  onSuccess,
}: ClockInDialogProps) {
  const { t } = useTranslation("attendance")
  const close = () => onOpenChange(false)

  const handleSuccess = (record: AttendanceRecordDto) => {
    close()
    onSuccess?.(record)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("record.clockIn.title")}</DialogTitle>
          <DialogDescription>
            {t("record.clockIn.description")}
          </DialogDescription>
        </DialogHeader>

        <ClockIn
          orgId={orgId}
          initialEmployeeId={initialEmployeeId}
          initialWorkDate={initialWorkDate}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  )
}
