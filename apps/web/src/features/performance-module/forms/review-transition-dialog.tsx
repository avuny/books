import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import type { ReviewTransitionAction } from "../lib/performance-transitions.js"
import { useUpdateReviewMutation } from "../performance-api.js"
import type { ReviewDto, ReviewStatus } from "../types.js"

export type ReviewTransitionDialogProps = {
  orgId: string
  reviewId: string
  action: ReviewTransitionAction
  target: ReviewStatus
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (review: ReviewDto) => void
}

/**
 * Confirm a named review transition (#1353): Start (DRAFT →
 * IN_PROGRESS), Submit (IN_PROGRESS → SUBMITTED) or Mark reviewed
 * (SUBMITTED → REVIEWED). Status moves through PATCH (D-PERF-17), so
 * this sends a status-only update; the server refuses anything its
 * state machine does not allow. REVIEWED → CLOSED stays the close
 * dialog's job.
 */
export function ReviewTransitionDialog({
  orgId,
  reviewId,
  action,
  target,
  open,
  onOpenChange,
  onSuccess,
}: ReviewTransitionDialogProps) {
  const { t } = useTranslation("performance")
  const [serverError, setServerError] = useState<string | null>(null)
  const updateMutation = useUpdateReviewMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        reviewId,
        data: { status: target },
      })
      onOpenChange(false)
      onSuccess?.(res.data as ReviewDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t(`review.transition.${action}.title`)}
        description={t(`review.transition.${action}.description`)}
        confirmLabel={t(`review.transition.${action}.submitLabel`)}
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
