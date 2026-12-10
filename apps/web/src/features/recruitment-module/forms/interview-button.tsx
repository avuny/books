import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { InterviewDto } from "../types.js"
import { InterviewDialog } from "./interview-dialog.js"

export type InterviewButtonProps = {
  orgId: string
  applicationId?: string
  /** Given: opens the update dialog for this interview. Omitted: opens the create dialog. */
  interview?: InterviewDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (interview: InterviewDto) => void
  /** Called when the dialog closes (edit flows use this to clear state). */
  onDone?: () => void
}

export function InterviewButton({
  orgId,
  applicationId,
  interview,
  display = "text",
  className,
  onSuccess,
  onDone,
}: InterviewButtonProps) {
  const { t } = useTranslation("recruitment")
  const [open, setOpen] = useState(Boolean(interview))
  const isUpdate = Boolean(interview)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) onDone?.()
  }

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

      <InterviewDialog
        orgId={orgId}
        applicationId={applicationId}
        interviewId={interview?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
