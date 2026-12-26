import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCompleteChecklistInstanceItemMutation } from "../onboarding-api.js"
import type {
  ChecklistInstanceItemDto,
  ChecklistInstanceItemStatus,
} from "../types.js"
import { CompleteChecklistInstanceItemForm } from "./complete-checklist-instance-item-form.js"
import {
  getCompleteChecklistInstanceItemDefaults,
  toCompleteChecklistInstanceItemInput,
  type CompleteChecklistInstanceItemFormValues,
} from "./complete-checklist-instance-item-form-schema.js"
import { useCompleteChecklistInstanceItemFormCopy } from "./use-complete-checklist-instance-item-form-copy.js"

export type CompleteChecklistInstanceItemDialogProps = {
  orgId: string
  instanceId: string
  /** The item to complete; only id + status are read. */
  item: Pick<ChecklistInstanceItemDto, "id" | "status"> & {
    status: ChecklistInstanceItemStatus
  }
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (item: ChecklistInstanceItemDto) => void
}

/**
 * Complete a checklist item (PENDING only). Completing the last open
 * item completes the instance. The note can carry an exit-interview
 * answer (R1 copy).
 */
export function CompleteChecklistInstanceItemDialog({
  orgId,
  instanceId,
  item,
  open,
  onOpenChange,
  onSuccess,
}: CompleteChecklistInstanceItemDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const completeMutation = useCompleteChecklistInstanceItemMutation(orgId)
  const copy = useCompleteChecklistInstanceItemFormCopy()

  const handleSubmit = async (
    values: CompleteChecklistInstanceItemFormValues
  ) => {
    setServerError(null)
    try {
      const res = await completeMutation.mutateAsync({
        orgId,
        instanceId,
        itemId: item.id,
        data: toCompleteChecklistInstanceItemInput(values),
      })
      onOpenChange(false)
      onSuccess?.(res.data as ChecklistInstanceItemDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("checklistInstanceItem.complete.title")}</DialogTitle>
          <DialogDescription>
            {t("checklistInstanceItem.complete.description")}
          </DialogDescription>
        </DialogHeader>
        <CompleteChecklistInstanceItemForm
          copy={copy}
          defaultValues={getCompleteChecklistInstanceItemDefaults()}
          onSubmit={handleSubmit}
          isPending={completeMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
