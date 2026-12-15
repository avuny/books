import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ChecklistTemplateDto } from "../types.js"
import { CreateChecklistTemplate } from "./create-checklist-template.js"
import { UpdateChecklistTemplate } from "./update-checklist-template.js"

export type ChecklistTemplateDialogProps = {
  orgId: string
  templateId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (template: ChecklistTemplateDto) => void
}

export function ChecklistTemplateDialog({
  orgId,
  templateId,
  open,
  onOpenChange,
  onSuccess,
}: ChecklistTemplateDialogProps) {
  const { t } = useTranslation("onboarding")
  const mode = templateId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (template: ChecklistTemplateDto) => {
    close()
    onSuccess?.(template)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`checklistTemplate.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`checklistTemplate.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {templateId ? (
          <UpdateChecklistTemplate
            key={templateId}
            orgId={orgId}
            templateId={templateId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateChecklistTemplate orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
