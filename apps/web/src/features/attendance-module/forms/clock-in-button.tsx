import { useState } from "react"
import { LogIn } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { AttendanceRecordDto } from "../types.js"
import { ClockInDialog } from "./clock-in-dialog.js"

export type ClockInButtonProps = {
  orgId: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (record: AttendanceRecordDto) => void
}

export function ClockInButton({
  orgId,
  display = "text",
  className,
  onSuccess,
}: ClockInButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)

  const label = t("actions.clockIn")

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
          <LogIn className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant="default"
          className={className}
          onClick={() => setOpen(true)}
        >
          <LogIn className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <ClockInDialog
        orgId={orgId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
