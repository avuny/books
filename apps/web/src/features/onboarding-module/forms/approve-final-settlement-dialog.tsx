import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useApproveFinalSettlementMutation } from "../onboarding-api.js"
import type { FinalSettlementDto } from "../types.js"
import { ApproveFinalSettlementForm } from "./approve-final-settlement-form.js"
import {
  getApproveFinalSettlementDefaults,
  toApproveFinalSettlementInput,
  type ApproveFinalSettlementFormValues,
} from "./approve-final-settlement-form-schema.js"
import { useApproveFinalSettlementFormCopy } from "./use-approve-final-settlement-form-copy.js"

export type ApproveFinalSettlementDialogProps = {
  orgId: string
  settlementId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (settlement: FinalSettlementDto) => void
}

/**
 * Approve a settlement (REVIEWED → APPROVED). The creator cannot
 * approve it (H12); an approval note is required when an unrecovered
 * balance remains (R3).
 */
export function ApproveFinalSettlementDialog({
  orgId,
  settlementId,
  open,
  onOpenChange,
  onSuccess,
}: ApproveFinalSettlementDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const approveMutation = useApproveFinalSettlementMutation(orgId)
  const copy = useApproveFinalSettlementFormCopy()

  const handleSubmit = async (values: ApproveFinalSettlementFormValues) => {
    setServerError(null)
    try {
      const res = await approveMutation.mutateAsync({
        orgId,
        settlementId,
        data: toApproveFinalSettlementInput(values),
      })
      onOpenChange(false)
      onSuccess?.(res.data as FinalSettlementDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("finalSettlement.approve.title")}</DialogTitle>
          <DialogDescription>
            {t("finalSettlement.approve.description")}
          </DialogDescription>
        </DialogHeader>
        <ApproveFinalSettlementForm
          copy={copy}
          defaultValues={getApproveFinalSettlementDefaults()}
          onSubmit={handleSubmit}
          isPending={approveMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
