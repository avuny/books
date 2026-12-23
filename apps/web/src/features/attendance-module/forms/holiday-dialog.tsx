import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { HolidayDto } from "../types.js"
import { CreateHoliday } from "./create-holiday.js"
import { UpdateHoliday } from "./update-holiday.js"

export type HolidayDialogProps = {
  orgId: string
  holidayId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (holiday: HolidayDto) => void
}

export function HolidayDialog({
  orgId,
  holidayId,
  open,
  onOpenChange,
  onSuccess,
}: HolidayDialogProps) {
  const { t } = useTranslation("attendance")
  const mode = holidayId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (holiday: HolidayDto) => {
    close()
    onSuccess?.(holiday)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`holiday.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`holiday.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {holidayId ? (
          <UpdateHoliday
            key={holidayId}
            orgId={orgId}
            holidayId={holidayId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateHoliday orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
