import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ApplicantDto } from "../types.js"
import { ApplicantDialog } from "./applicant-dialog.js"

export type ApplicantButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this applicant. Omitted: opens the create dialog. */
  applicant?: ApplicantDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (applicant: ApplicantDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
}

export function ApplicantButton({
  orgId,
  applicant,
  display = "text",
  className,
  onSuccess,
  onDone,
}: ApplicantButtonProps) {
  const { t } = useTranslation("recruitment")
  const [open, setOpen] = useState(Boolean(applicant))
  const isUpdate = Boolean(applicant)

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

      <ApplicantDialog
        orgId={orgId}
        applicantId={applicant?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
