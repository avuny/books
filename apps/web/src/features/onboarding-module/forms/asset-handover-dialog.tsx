import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { AssetHandoverDto } from "../types.js"
import { CreateAssetHandover } from "./create-asset-handover.js"

export type AssetHandoverDialogProps = {
  orgId: string
  instanceId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (handover: AssetHandoverDto) => void
}

export function AssetHandoverDialog({
  orgId,
  instanceId,
  open,
  onOpenChange,
  onSuccess,
}: AssetHandoverDialogProps) {
  const { t } = useTranslation("onboarding")
  const close = () => onOpenChange(false)

  const handleSuccess = (handover: AssetHandoverDto) => {
    close()
    onSuccess?.(handover)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("assetHandover.create.title")}</DialogTitle>
          <DialogDescription>
            {t("assetHandover.create.description")}
          </DialogDescription>
        </DialogHeader>

        <CreateAssetHandover
          orgId={orgId}
          instanceId={instanceId}
          onSuccess={handleSuccess}
        />
      </DialogContent>
    </Dialog>
  )
}
