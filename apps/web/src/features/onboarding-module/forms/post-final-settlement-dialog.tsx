import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { usePostFinalSettlementMutation } from "../onboarding-api.js"
import type { FinalSettlementDto } from "../types.js"

export type PostFinalSettlementDialogProps = {
  orgId: string
  settlementId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (settlement: FinalSettlementDto) => void
}

/**
 * Post a settlement through accounting (APPROVED → POSTED). Until the
 * accounting owner lands SALARIES_PAYABLE + the final_settlement event
 * (D-ONB-2), the server always refuses with
 * HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE (409) — the button is offered
 * so the refusal is visible, never an accounting call (HR never posts
 * its own journals). The endpoint takes an empty body, so this is a
 * confirm dialog with no form.
 */
export function PostFinalSettlementDialog({
  orgId,
  settlementId,
  open,
  onOpenChange,
  onSuccess,
}: PostFinalSettlementDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const postMutation = usePostFinalSettlementMutation(orgId)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const res = await postMutation.mutateAsync({ orgId, settlementId })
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
        title={t("finalSettlement.post.title")}
        description={t("finalSettlement.post.description")}
        confirmLabel={t("finalSettlement.post.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirm}
        isLoading={postMutation.isPending}
      />
      {serverError && open ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
    </>
  )
}
