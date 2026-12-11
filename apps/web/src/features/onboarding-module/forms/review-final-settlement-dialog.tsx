import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useReviewFinalSettlementMutation } from "../onboarding-api.js"
import type { FinalSettlementDto } from "../types.js"

export type ReviewFinalSettlementDialogProps = {
  orgId: string
  settlementId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (settlement: FinalSettlementDto) => void
}

/**
 * Review a settlement (DRAFT → REVIEWED). The employee must be
 * terminated. The endpoint takes an empty body, so this is a confirm
 * dialog with no form.
 */
export function ReviewFinalSettlementDialog({
  orgId,
  settlementId,
  open,
  onOpenChange,
  onSuccess,
}: ReviewFinalSettlementDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const reviewMutation = useReviewFinalSettlementMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await reviewMutation.mutateAsync({ orgId, settlementId })
      onOpenChange(false)
      onSuccess?.(res.data as FinalSettlementDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t("finalSettlement.review.title")}
        description={t("finalSettlement.review.description")}
        confirmLabel={t("finalSettlement.review.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirm}
        isLoading={reviewMutation.isPending}
      />
      {serverError && open ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
    </>
  )
}
