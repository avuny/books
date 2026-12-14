import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useReopenChecklistInstanceItemMutation } from "../onboarding-api.js"
import type { ChecklistInstanceItemDto } from "../types.js"

export type ReopenChecklistInstanceItemDialogProps = {
  orgId: string
  instanceId: string
  itemId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (item: ChecklistInstanceItemDto) => void
}

/**
 * Reopen a checklist item (COMPLETED/SKIPPED → PENDING). The endpoint
 * takes an empty body, so this is a confirm dialog with no form.
 */
export function ReopenChecklistInstanceItemDialog({
  orgId,
  instanceId,
  itemId,
  open,
  onOpenChange,
  onSuccess,
}: ReopenChecklistInstanceItemDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const reopenMutation = useReopenChecklistInstanceItemMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await reopenMutation.mutateAsync({
        orgId,
        instanceId,
        itemId,
      })
      onOpenChange(false)
      onSuccess?.(res.data as ChecklistInstanceItemDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("checklistInstanceItem.reopen.title")}
        description={t("checklistInstanceItem.reopen.description")}
        confirmLabel={t("checklistInstanceItem.reopen.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirm}
        isLoading={reopenMutation.isPending}
      />
      {serverError && open ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
    </>
  )
}
