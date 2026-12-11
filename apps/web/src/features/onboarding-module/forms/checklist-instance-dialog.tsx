import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ChecklistInstanceDto } from "../types.js"
import { CreateChecklistInstance } from "./create-checklist-instance.js"
import { UpdateChecklistInstance } from "./update-checklist-instance.js"

export type ChecklistInstanceDialogProps = {
  orgId: string
  checklistInstanceId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (instance: ChecklistInstanceDto) => void
}

export function ChecklistInstanceDialog({
  orgId,
  checklistInstanceId,
  open,
  onOpenChange,
  onSuccess,
}: ChecklistInstanceDialogProps) {
  const { t } = useTranslation("onboarding")
  const mode = checklistInstanceId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (instance: ChecklistInstanceDto) => {
    close()
    onSuccess?.(instance)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`checklistInstance.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`checklistInstance.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {checklistInstanceId ? (
          <UpdateChecklistInstance
            key={checklistInstanceId}
            orgId={orgId}
            checklistInstanceId={checklistInstanceId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateChecklistInstance orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
