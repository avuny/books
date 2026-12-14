import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { HolidayCalendarDto } from "../types.js"
import { HolidayCalendarDialog } from "./holiday-calendar-dialog.js"

export type HolidayCalendarButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  calendarId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (calendar: HolidayCalendarDto) => void
}

export function HolidayCalendarButton({
  orgId,
  calendarId,
  display = "text",
  className,
  onSuccess,
}: HolidayCalendarButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(calendarId)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

  return (
    <>
      {isUpdate && display === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant={isUpdate ? "outline" : "default"}
          className={className}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <HolidayCalendarDialog
        orgId={orgId}
        calendarId={calendarId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
