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

import { useCompleteAssetHandoverMutation } from "../onboarding-api.js"
import type { AssetHandoverDto } from "../types.js"
import { CompleteAssetHandoverForm } from "./complete-asset-handover-form.js"
import {
  getCompleteAssetHandoverDefaults,
  toCompleteAssetHandoverInput,
  type CompleteAssetHandoverFormValues,
} from "./complete-asset-handover-form-schema.js"
import { useCompleteAssetHandoverFormCopy } from "./use-complete-asset-handover-form-copy.js"

export type CompleteAssetHandoverDialogProps = {
  orgId: string
  instanceId: string
  handoverId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (handover: AssetHandoverDto) => void
}

/** Mark an asset as handed over (PENDING → HANDED_OVER). */
export function CompleteAssetHandoverDialog({
  orgId,
  instanceId,
  handoverId,
  open,
  onOpenChange,
  onSuccess,
}: CompleteAssetHandoverDialogProps) {
  const { t } = useTranslation("onboarding")
  const [serverError, setServerError] = useState<string | null>(null)
  const completeMutation = useCompleteAssetHandoverMutation(orgId)
  const copy = useCompleteAssetHandoverFormCopy()

  const handleSubmit = async (values: CompleteAssetHandoverFormValues) => {
    setServerError(null)
    try {
      const res = await completeMutation.mutateAsync({
        orgId,
        instanceId,
        handoverId,
        data: toCompleteAssetHandoverInput(values),
      })
      onOpenChange(false)
      onSuccess?.(res.data as AssetHandoverDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("assetHandover.complete.title")}</DialogTitle>
          <DialogDescription>
            {t("assetHandover.complete.description")}
          </DialogDescription>
        </DialogHeader>
        <CompleteAssetHandoverForm
          copy={copy}
          defaultValues={getCompleteAssetHandoverDefaults()}
          onSubmit={handleSubmit}
          isPending={completeMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
