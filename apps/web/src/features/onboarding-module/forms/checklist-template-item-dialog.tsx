import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ChecklistTemplateItemDto } from "../types.js"
import { CreateChecklistTemplateItem } from "./create-checklist-template-item.js"
import { UpdateChecklistTemplateItem } from "./update-checklist-template-item.js"

export type ChecklistTemplateItemDialogProps = {
  orgId: string
  templateId: string
  itemId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (item: ChecklistTemplateItemDto) => void
}

export function ChecklistTemplateItemDialog({
  orgId,
  templateId,
  itemId,
  open,
  onOpenChange,
  onSuccess,
}: ChecklistTemplateItemDialogProps) {
  const { t } = useTranslation("onboarding")
  const mode = itemId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (item: ChecklistTemplateItemDto) => {
    close()
    onSuccess?.(item)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`checklistTemplateItem.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`checklistTemplateItem.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {itemId ? (
          <UpdateChecklistTemplateItem
            key={itemId}
            orgId={orgId}
            templateId={templateId}
            itemId={itemId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateChecklistTemplateItem
            orgId={orgId}
            templateId={templateId}
            onSuccess={handleSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
