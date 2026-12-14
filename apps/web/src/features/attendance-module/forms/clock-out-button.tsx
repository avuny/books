import { useState } from "react"
import { LogOut } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { AttendanceRecordDto } from "../types.js"
import { ClockOutDialog } from "./clock-out-dialog.js"

export type ClockOutButtonProps = {
  orgId: string
  recordId: string
  /** The open record's work date, used to build the clock-out instant. */
  workDate: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (record: AttendanceRecordDto) => void
}

export function ClockOutButton({
  orgId,
  recordId,
  workDate,
  display = "text",
  className,
  onSuccess,
}: ClockOutButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)

  const label = t("actions.clockOut")

  return (
    <>
      {display === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <LogOut className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant="default"
          className={className}
          onClick={() => setOpen(true)}
        >
          <LogOut className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <ClockOutDialog
        orgId={orgId}
        recordId={recordId}
        workDate={workDate}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
