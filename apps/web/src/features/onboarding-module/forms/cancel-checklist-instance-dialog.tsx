import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCancelChecklistInstanceMutation } from "../onboarding-api.js"
import type { ChecklistInstanceDto } from "../types.js"

export type CancelChecklistInstanceDialogProps = {
  orgId: string
  instanceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (instance: ChecklistInstanceDto) => void
}

/**
 * Cancel a checklist (NOT_STARTED/IN_PROGRESS → CANCELLED). Completed
 * items stay completed. The endpoint takes an empty body, so this is a
 * confirm dialog with no form.
 */
export function CancelChecklistInstanceDialog({
  orgId,
  instanceId,
  open,
  onOpenChange,
  onSuccess,
}: CancelChecklistInstanceDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const cancelMutation = useCancelChecklistInstanceMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await cancelMutation.mutateAsync({ orgId, instanceId })
      onOpenChange(false)
      onSuccess?.(res.data as ChecklistInstanceDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("checklistInstance.cancel.title")}
        description={t("checklistInstance.cancel.description")}
        confirmLabel={t("checklistInstance.cancel.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirm}
        isLoading={cancelMutation.isPending}
      />
      {serverError && open ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
    </>
  )
}
