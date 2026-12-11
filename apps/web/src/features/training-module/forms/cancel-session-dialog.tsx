
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useUpdateTrainingSessionMutation } from "../training-api.js"
import type { TrainingSessionDto } from "../types.js"
import { TrainingConfirmDialog } from "./training-confirm-dialog.js"

export type CancelSessionDialogProps = {
  orgId: string
  sessionId: string
  /** Already-localized session name for the description. */
  sessionName: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (session: TrainingSessionDto) => void
}

/**
 * Cancel a session (PATCH status CANCELLED, D-TRN-3). The server
 * refusal renders inside the dialog, never behind the modal.
 */
export function CancelSessionDialog({
  orgId,
  sessionId,
  sessionName,
  open,
  onOpenChange,
  onSuccess,
}: CancelSessionDialogProps) {
  const { t } = useTranslation("training")
  const [serverError, setServerError] = useState<string | null>(null)
  const updateMutation = useUpdateTrainingSessionMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        sessionId,
        data: { status: "CANCELLED" },
      })
      onOpenChange(false)
      onSuccess?.(res.data as TrainingSessionDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <TrainingConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setServerError(null)
        onOpenChange(next)
      }}
      title={t("session.cancel.title")}
      description={t("session.cancel.description").replace(
        "{name}",
        sessionName,
      )}
      confirmLabel={t("session.cancel.submitLabel")}
      cancelLabel={t("actions.cancel")}
      onConfirm={handleConfirm}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
