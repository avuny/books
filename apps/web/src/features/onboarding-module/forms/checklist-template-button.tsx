import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ChecklistTemplateDto } from "../types.js"
import { ChecklistTemplateDialog } from "./checklist-template-dialog.js"

export type ChecklistTemplateButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this template. Omitted: opens the create dialog. */
  template?: ChecklistTemplateDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (template: ChecklistTemplateDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
}

export function ChecklistTemplateButton({
  orgId,
  template,
  display = "text",
  className,
  onSuccess,
  onDone,
}: ChecklistTemplateButtonProps) {
  const { t } = useTranslation("onboarding")
  const [open, setOpen] = useState(Boolean(template))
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

      <ChecklistTemplateDialog
        orgId={orgId}
        templateId={template?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
