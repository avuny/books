import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useUpdateReviewCycleMutation } from "../performance-api.js"
import type { ReviewCycleDto } from "../types.js"

export type OpenReviewCycleDialogProps = {
  orgId: string
  cycleId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (cycle: ReviewCycleDto) => void
}

/**
 * Open a review cycle (DRAFT → OPEN, #1353). Status moves through
 * PATCH (D-PERF-17), so this sends a status-only update; the server
 * refuses anything its state machine does not allow.
 */
export function OpenReviewCycleDialog({
  orgId,
  cycleId,
  open,
  onOpenChange,
  onSuccess,
}: OpenReviewCycleDialogProps) {
  const { t } = useTranslation("performance")
  const [serverError, setServerError] = useState<string | null>(null)
  const updateMutation = useUpdateReviewCycleMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        cycleId,
        data: { status: "OPEN" },
      })
      onOpenChange(false)
      onSuccess?.(res.data as ReviewCycleDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("reviewCycle.open.title")}
        description={t("reviewCycle.open.description")}
        confirmLabel={t("reviewCycle.open.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirm}
        isLoading={updateMutation.isPending}
      />
      {serverError && open ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
    </>
  )
}
