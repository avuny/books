import { useState } from "react"
import { NotebookPen } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { AttendanceCorrectionDto } from "../types.js"
import { CorrectionDialog } from "./correction-dialog.js"

export type CorrectionButtonProps = {
  orgId: string
  recordId: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (correction: AttendanceCorrectionDto) => void
}

export function CorrectionButton({
  orgId,
  recordId,
  display = "text",
  className,
  onSuccess,
}: CorrectionButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)

  const label = t("actions.requestCorrection")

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
          <NotebookPen className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className={className}
          onClick={() => setOpen(true)}
        >
          <NotebookPen className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <CorrectionDialog
        orgId={orgId}
        recordId={recordId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
