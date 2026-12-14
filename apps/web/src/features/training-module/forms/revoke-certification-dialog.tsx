
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  Field,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Textarea } from "@workspace/ui/components/textarea"

import { useUpdateCertificationMutation } from "../training-api.js"
import type { CertificationDto } from "../types.js"
import { TrainingConfirmDialog } from "./training-confirm-dialog.js"

export type RevokeCertificationDialogProps = {
  orgId: string
  certificationId: string
  /** Already-localized certification name for the description. */
  certificationName: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (certification: CertificationDto) => void
}

/**
 * Revoke a certification (PATCH revokedAt + optional reason,
 * D-TRN-6); pending reminders stop. The server refusal renders
 * inside the dialog.
 */
export function RevokeCertificationDialog({
  orgId,
  certificationId,
  certificationName,
  open,
  onOpenChange,
  onSuccess,
}: RevokeCertificationDialogProps) {
  const { t } = useTranslation("training")
  const [reason, setReason] = useState("")
  const [serverError, setServerError] = useState<string | null>(null)
  const updateMutation = useUpdateCertificationMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        certificationId,
        data: {
          revokedAt: new Date().toISOString(),
          revokedReason: reason.trim() === "" ? null : reason.trim(),
        },
      })
      onOpenChange(false)
      onSuccess?.(res.data as CertificationDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <TrainingConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setServerError(null)
          setReason("")
        }
        onOpenChange(next)
      }}
      title={t("certification.revoke.title")}
      description={t("certification.revoke.description").replace(
        "{name}",
        certificationName,
      )}
      confirmLabel={t("certification.revoke.submitLabel")}
      cancelLabel={t("actions.cancel")}
      onConfirm={handleConfirm}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    >
      <Field>
        <FieldLabel htmlFor="revokedReason">
          {t("fields.revokedReason.label")}
        </FieldLabel>
        <Textarea
          id="revokedReason"
          value={reason}
          placeholder={t("fields.revokedReason.placeholder")}
          disabled={updateMutation.isPending}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
    </TrainingConfirmDialog>
  )
}
