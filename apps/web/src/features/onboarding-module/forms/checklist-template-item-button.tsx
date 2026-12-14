import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ChecklistTemplateItemDto } from "../types.js"
import { ChecklistTemplateItemDialog } from "./checklist-template-item-dialog.js"

export type ChecklistTemplateItemButtonProps = {
  orgId: string
  templateId: string
  /** Given: opens the update dialog for this item. Omitted: opens the create dialog. */
  item?: ChecklistTemplateItemDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (item: ChecklistTemplateItemDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
}

export function ChecklistTemplateItemButton({
  orgId,
  templateId,
  item,
  display = "text",
  className,
  onSuccess,
  onDone,
}: ChecklistTemplateItemButtonProps) {
  const { t } = useTranslation("onboarding")
  const [open, setOpen] = useState(Boolean(item))
  const isUpdate = Boolean(item)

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

      <ChecklistTemplateItemDialog
        orgId={orgId}
        templateId={templateId}
        itemId={item?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
