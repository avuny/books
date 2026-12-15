import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ReviewTemplateDto } from "../types.js"
import { CreateReviewTemplate } from "./create-review-template.js"
import { UpdateReviewTemplate } from "./update-review-template.js"

export type ReviewTemplateDialogProps = {
  orgId: string
  cycleId: string
  templateId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (template: ReviewTemplateDto) => void
}

export function ReviewTemplateDialog({
  orgId,
  cycleId,
  templateId,
  open,
  onOpenChange,
  onSuccess,
}: ReviewTemplateDialogProps) {
  const { t } = useTranslation("performance")
  const mode = templateId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (template: ReviewTemplateDto) => {
    close()
    onSuccess?.(template)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`reviewTemplate.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`reviewTemplate.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {templateId ? (
          <UpdateReviewTemplate
            key={templateId}
            orgId={orgId}
            cycleId={cycleId}
            templateId={templateId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateReviewTemplate
            orgId={orgId}
            cycleId={cycleId}
            onSuccess={handleSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
