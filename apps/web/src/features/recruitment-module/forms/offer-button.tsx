import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { OfferDto } from "../types.js"
import { OfferDialog } from "./offer-dialog.js"

export type OfferButtonProps = {
  orgId: string
  applicationId?: string
  /** Given: opens the update dialog for this offer. Omitted: opens the create dialog. */
  offer?: OfferDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (offer: OfferDto) => void
  /** Called when the dialog closes (edit flows use this to clear state). */
  onDone?: () => void
}

export function OfferButton({
  orgId,
  applicationId,
  offer,
  display = "text",
  className,
  onSuccess,
  onDone,
}: OfferButtonProps) {
  const { t } = useTranslation("recruitment")
  const [open, setOpen] = useState(Boolean(offer))
  const isUpdate = Boolean(offer)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) onDone?.()
  }

  return (
    <>
      {isUpdate && display === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant={isUpdate ? "outline" : "default"}
          className={className}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <OfferDialog
        orgId={orgId}
        applicationId={applicationId}
        offerId={offer?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
