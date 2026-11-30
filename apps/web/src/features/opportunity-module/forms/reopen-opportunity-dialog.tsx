import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"

import {
  normalizeOpportunity,
  useReopenOpportunityMutation,
} from "../opportunity-api.js"
import type { OpportunityDto } from "../types.js"

export type ReopenOpportunityDialogProps = {
  orgId: string
  opportunity: OpportunityDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (opportunity: OpportunityDto) => void
}

// Composition only: strings + API behavior wired into the confirm dialog.
export function ReopenOpportunityDialog({
  orgId,
  opportunity,
  open,
  onOpenChange,
  onSuccess,
}: ReopenOpportunityDialogProps) {
  const { t } = useTranslation("opportunity")
  const [serverError, setServerError] = useState<string | null>(null)
  const reopenMutation = useReopenOpportunityMutation(orgId)
  const close = () => onOpenChange(false)

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const response = await reopenMutation.mutateAsync({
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
      title={t("reopen.title")}
      description={
        serverError ?? t("reopen.description", { name: opportunity.title })
      }
      confirmLabel={t("reopen.submitLabel")}
      cancelLabel={t("actions.cancel")}
      isLoading={reopenMutation.isPending}
      onConfirm={() => void handleConfirm()}
      destructive={false}
    />
  )
}
