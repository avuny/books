import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { HolidayCalendarDto } from "../types.js"
import { CreateHolidayCalendar } from "./create-holiday-calendar.js"
import { UpdateHolidayCalendar } from "./update-holiday-calendar.js"

export type HolidayCalendarDialogProps = {
  orgId: string
  calendarId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (calendar: HolidayCalendarDto) => void
}

export function HolidayCalendarDialog({
  orgId,
  calendarId,
  open,
  onOpenChange,
  onSuccess,
}: HolidayCalendarDialogProps) {
  const { t } = useTranslation("attendance")
  const mode = calendarId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (calendar: HolidayCalendarDto) => {
    close()
    onSuccess?.(calendar)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`holidayCalendar.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`holidayCalendar.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {calendarId ? (
          <UpdateHolidayCalendar
            key={calendarId}
            orgId={orgId}
            calendarId={calendarId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateHolidayCalendar orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
