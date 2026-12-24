import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { OfferDto } from "../types.js"
import { CreateOffer } from "./create-offer.js"
import { UpdateOffer } from "./update-offer.js"

export type OfferDialogProps = {
  orgId: string
  applicationId?: string
  offerId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (offer: OfferDto) => void
}

export function OfferDialog({
  orgId,
  applicationId,
  offerId,
  open,
  onOpenChange,
  onSuccess,
}: OfferDialogProps) {
  const { t } = useTranslation("recruitment")
  const mode = offerId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (offer: OfferDto) => {
    close()
    onSuccess?.(offer)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`offer.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`offer.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {offerId ? (
          <UpdateOffer
            key={offerId}
            orgId={orgId}
            offerId={offerId}
            onSuccess={handleSuccess}
          />
        ) : applicationId ? (
          <CreateOffer
            orgId={orgId}
            applicationId={applicationId}
            onSuccess={handleSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
