import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { CampaignDto } from "../types.js"
import { CampaignDialog } from "./campaign-dialog.js"

export type CampaignButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  campaignId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (campaign: CampaignDto) => void
}

export function CampaignButton({
  orgId,
  campaignId,
  display = "text",
  className,
  onSuccess,
}: CampaignButtonProps) {
  const { t } = useTranslation("campaign")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(campaignId)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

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

      <CampaignDialog
        orgId={orgId}
        campaignId={campaignId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
