import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { AttendanceRecordDto } from "../types.js"
import { ClockOut } from "./clock-out.js"

export type ClockOutDialogProps = {
  orgId: string
  recordId: string
  /** The open record's work date, used to build the clock-out instant. */
  workDate: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (record: AttendanceRecordDto) => void
}

export function ClockOutDialog({
  orgId,
  recordId,
  workDate,
  open,
  onOpenChange,
  onSuccess,
}: ClockOutDialogProps) {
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
          <DialogTitle>{t("record.clockOut.title")}</DialogTitle>
          <DialogDescription>
            {t("record.clockOut.description")}
          </DialogDescription>
        </DialogHeader>

        <ClockOut
          orgId={orgId}
          recordId={recordId}
          workDate={workDate}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  )
}
