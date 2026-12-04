import { useState } from "react"
import { Scale } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { AttendanceCorrectionDto } from "../types.js"
import { DecideCorrectionDialog } from "./decide-correction-dialog.js"

export type DecideCorrectionButtonProps = {
  orgId: string
  correctionId: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (correction: AttendanceCorrectionDto) => void
}

export function DecideCorrectionButton({
  orgId,
  correctionId,
  display = "text",
  className,
  onSuccess,
}: DecideCorrectionButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)

  const label = t("correction.decide.title")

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
          <Scale className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className={className}
          onClick={() => setOpen(true)}
        >
          <Scale className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <DecideCorrectionDialog
        orgId={orgId}
        correctionId={correctionId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
