
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useUpdateEnrollmentMutation } from "../training-api.js"
import type { EnrollmentDto } from "../types.js"
import { TrainingConfirmDialog } from "./training-confirm-dialog.js"

export type CancelEnrollmentDialogProps = {
  orgId: string
  enrollmentId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (enrollment: EnrollmentDto) => void
}

/**
 * Cancel an enrollment (PATCH status CANCELLED, D-TRN-4); the seat
 * is freed. The server refusal renders inside the dialog.
 */
export function CancelEnrollmentDialog({
  orgId,
  enrollmentId,
  open,
  onOpenChange,
  onSuccess,
}: CancelEnrollmentDialogProps) {
  const { t } = useTranslation("training")
  const [serverError, setServerError] = useState<string | null>(null)
  const updateMutation = useUpdateEnrollmentMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        enrollmentId,
        data: { status: "CANCELLED", result: null },
      })
      onOpenChange(false)
      onSuccess?.(res.data as EnrollmentDto)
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
      title={t("enrollment.cancel.title")}
      description={t("enrollment.cancel.description")}
      confirmLabel={t("enrollment.cancel.submitLabel")}
      cancelLabel={t("actions.cancel")}
      onConfirm={handleConfirm}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
