import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCloseReviewMutation } from "../performance-api.js"
import type { ReviewDto } from "../types.js"

export type CloseReviewDialogProps = {
  orgId: string
  reviewId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (review: ReviewDto) => void
}

/**
 * Close a review (REVIEWED → CLOSED). The close enforces R1: the
 * employee's goals in the cycle must total 10000 basis points
 * (HR_REVIEW_WEIGHTS_INCOMPLETE, 409). The endpoint takes an empty
 * body, so this is a confirm dialog with no form.
 */
export function CloseReviewDialog({
  orgId,
  reviewId,
  open,
  onOpenChange,
  onSuccess,
}: CloseReviewDialogProps) {
  const { t } = useTranslation("performance")
  const [serverError, setServerError] = useState<string | null>(null)
  const closeMutation = useCloseReviewMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await closeMutation.mutateAsync({ orgId, reviewId })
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
        title={t("review.close.title")}
        description={t("review.close.description")}
        confirmLabel={t("review.close.submitLabel")}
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
