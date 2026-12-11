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

import { useSkipChecklistInstanceItemMutation } from "../onboarding-api.js"
import type {
  ChecklistInstanceItemDto,
  ChecklistInstanceItemStatus,
} from "../types.js"
import { SkipChecklistInstanceItemForm } from "./skip-checklist-instance-item-form.js"
import {
  getSkipChecklistInstanceItemDefaults,
  toSkipChecklistInstanceItemInput,
  type SkipChecklistInstanceItemFormValues,
} from "./skip-checklist-instance-item-form-schema.js"
import { useSkipChecklistInstanceItemFormCopy } from "./use-skip-checklist-instance-item-form-copy.js"

export type SkipChecklistInstanceItemDialogProps = {
  orgId: string
  instanceId: string
  /** The item to skip; only id + status are read. */
  item: Pick<ChecklistInstanceItemDto, "id" | "status"> & {
    status: ChecklistInstanceItemStatus
  }
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (item: ChecklistInstanceItemDto) => void
}

/**
 * Skip a checklist item (PENDING only). Required items cannot be
 * skipped — the server refuses those (409); the instance-item DTO
 * carries no required flag, so the UI offers skip and the server decides.
 */
export function SkipChecklistInstanceItemDialog({
  orgId,
  instanceId,
  item,
  open,
  onOpenChange,
  onSuccess,
}: SkipChecklistInstanceItemDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const skipMutation = useSkipChecklistInstanceItemMutation(orgId)
  const copy = useSkipChecklistInstanceItemFormCopy()

  const handleSubmit = async (values: SkipChecklistInstanceItemFormValues) => {
    setServerError(null)
    try {
      const res = await skipMutation.mutateAsync({
        orgId,
        instanceId,
        itemId: item.id,
        data: toSkipChecklistInstanceItemInput(values),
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
          <DialogTitle>{t("checklistInstanceItem.skip.title")}</DialogTitle>
          <DialogDescription>
            {t("checklistInstanceItem.skip.description")}
          </DialogDescription>
        </DialogHeader>
        <SkipChecklistInstanceItemForm
          copy={copy}
          defaultValues={getSkipChecklistInstanceItemDefaults()}
          onSubmit={handleSubmit}
          isPending={skipMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
