import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"

import {
  normalizeOpportunity,
  useWinOpportunityMutation,
} from "../opportunity-api.js"
import type { OpportunityDto } from "../types.js"

export type WinOpportunityDialogProps = {
  orgId: string
  opportunity: OpportunityDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (opportunity: OpportunityDto) => void
}

// Composition only: strings + API behavior wired into the confirm dialog.
// Only open when the deal has a converted customer (callers guarantee this);
// without one there is nothing to confirm, so render nothing.
export function WinOpportunityDialog({
  orgId,
  opportunity,
  open,
  onOpenChange,
  onSuccess,
}: WinOpportunityDialogProps) {
  const { t } = useTranslation("opportunity")
  const [serverError, setServerError] = useState<string | null>(null)
  const winMutation = useWinOpportunityMutation(orgId)
  const close = () => onOpenChange(false)

  if (opportunity.partyId === null) return null

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const response = await winMutation.mutateAsync({
        orgId,
        opportunityId: opportunity.id,
      })
      close()
      onSuccess?.(normalizeOpportunity(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setServerError(null)
        onOpenChange(next)
      }}
      title={t("win.title")}
      description={
        serverError ?? t("win.description", { name: opportunity.title })
      }
      confirmLabel={t("win.submitLabel")}
      cancelLabel={t("actions.cancel")}
      isLoading={winMutation.isPending}
      onConfirm={() => void handleConfirm()}
      destructive={false}
    />
  )
}
