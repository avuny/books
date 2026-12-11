import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ReviewTemplateDto } from "../types.js"
import { ReviewTemplateDialog } from "./review-template-dialog.js"

export type ReviewTemplateButtonProps = {
  orgId: string
  cycleId: string
  /** Given: opens the update dialog for this template. Omitted: opens the create dialog. */
  template?: ReviewTemplateDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (template: ReviewTemplateDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  defaultOpen?: boolean
}

export function ReviewTemplateButton({
  orgId,
  cycleId,
  template,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: ReviewTemplateButtonProps) {
  const { t } = useTranslation("performance")
  const [open, setOpen] = useState(defaultOpen ?? Boolean(template))
  const isUpdate = Boolean(template)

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

      <ReviewTemplateDialog
        orgId={orgId}
        cycleId={cycleId}
        templateId={template?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
