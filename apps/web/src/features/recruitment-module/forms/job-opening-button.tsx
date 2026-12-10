import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { JobOpeningDto } from "../types.js"
import { JobOpeningDialog } from "./job-opening-dialog.js"

export type JobOpeningButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this opening. Omitted: opens the create dialog. */
  opening?: JobOpeningDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (opening: JobOpeningDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
}

export function JobOpeningButton({
  orgId,
  opening,
  display = "text",
  className,
  onSuccess,
  onDone,
}: JobOpeningButtonProps) {
  const { t } = useTranslation("recruitment")
  const [open, setOpen] = useState(Boolean(opening))
  const isUpdate = Boolean(opening)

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

      <JobOpeningDialog
        orgId={orgId}
        jobOpeningId={opening?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
