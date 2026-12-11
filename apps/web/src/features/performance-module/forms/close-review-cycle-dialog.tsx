import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCloseReviewCycleMutation } from "../performance-api.js"
import type { ReviewCycleDto } from "../types.js"

export type CloseReviewCycleDialogProps = {
  orgId: string
  cycleId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (cycle: ReviewCycleDto) => void
}

/**
 * Close a review cycle (OPEN → CLOSED). The close requires all reviews
 * in the cycle to be CLOSED first, and a closed cycle is read-only.
 * The endpoint takes an empty body, so this is a confirm dialog with
 * no form.
 */
export function CloseReviewCycleDialog({
  orgId,
  cycleId,
  open,
  onOpenChange,
  onSuccess,
}: CloseReviewCycleDialogProps) {
  const { t } = useTranslation("performance")
  const [serverError, setServerError] = useState<string | null>(null)
  const closeMutation = useCloseReviewCycleMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await closeMutation.mutateAsync({ orgId, cycleId })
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
        title={t("reviewCycle.close.title")}
        description={t("reviewCycle.close.description")}
        confirmLabel={t("reviewCycle.close.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirm}
        isLoading={closeMutation.isPending}
      />
      {serverError && open ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
    </>
  )
}
