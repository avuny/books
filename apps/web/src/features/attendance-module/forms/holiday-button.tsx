import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { HolidayDto } from "../types.js"
import { HolidayDialog } from "./holiday-dialog.js"

export type HolidayButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  holidayId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (holiday: HolidayDto) => void
}

export function HolidayButton({
  orgId,
  holidayId,
  display = "text",
  className,
  onSuccess,
}: HolidayButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(holidayId)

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

      <HolidayDialog
        orgId={orgId}
        holidayId={holidayId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
