import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { CampaignDto } from "../types.js"
import { CreateCampaign } from "./create-campaign.js"
import { UpdateCampaign } from "./update-campaign.js"

export type CampaignDialogProps = {
  orgId: string
  campaignId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (campaign: CampaignDto) => void
}

export function CampaignDialog({
  orgId,
  campaignId,
  open,
  onOpenChange,
  onSuccess,
}: CampaignDialogProps) {
  const { t } = useTranslation("campaign")
  const mode = campaignId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (campaign: CampaignDto) => {
    close()
    onSuccess?.(campaign)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {campaignId ? (
          <UpdateCampaign
            key={campaignId}
            orgId={orgId}
            campaignId={campaignId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateCampaign orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
