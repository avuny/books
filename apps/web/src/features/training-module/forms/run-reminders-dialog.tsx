
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useRunCertificationRemindersMutation } from "../training-api.js"
import type { RunCertificationRemindersResponse } from "../types.js"
import { TrainingConfirmDialog } from "./training-confirm-dialog.js"

export type RunRemindersDialogProps = {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (result: RunCertificationRemindersResponse) => void
}

/**
 * Manual reminder run (AC3, D-TRN-11): creates due in-app reminders,
 * idempotent per certification + lead time. The created count and
 * any server refusal render inside the dialog.
 */
export function RunRemindersDialog({
  orgId,
  open,
  onOpenChange,
  onSuccess,
}: RunRemindersDialogProps) {
  const { t } = useTranslation("training")
  const [serverError, setServerError] = useState<string | null>(null)
  const [result, setResult] =
    useState<RunCertificationRemindersResponse | null>(null)
  const runMutation = useRunCertificationRemindersMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await runMutation.mutateAsync({ orgId, data: {} })
      const data = res.data as RunCertificationRemindersResponse
      setResult(data)
      onSuccess?.(data)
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
          setResult(null)
        }
        onOpenChange(next)
      }}
      title={t("reminder.run.title")}
      description={t("reminder.run.description")}
      confirmLabel={t("reminder.run.submitLabel")}
      cancelLabel={t("actions.cancel")}
      onConfirm={handleConfirm}
      isPending={runMutation.isPending}
      destructive={false}
      errorMessage={serverError}
    >
      {result ? (
        <p role="status" className="text-sm text-foreground">
          {t("reminder.run.result").replace(
            "{count}",
            String(result.createdCount),
          )}
        </p>
      ) : null}
    </TrainingConfirmDialog>
  )
}
