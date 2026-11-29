import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { LeadDto } from "../types.js"
import { LeadDialog } from "./lead-dialog.js"

export type LeadButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  leadId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (lead: LeadDto) => void
}

export function LeadButton({
  orgId,
  leadId,
  display = "text",
  className,
  onSuccess,
}: LeadButtonProps) {
  const { t } = useTranslation("crm")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(leadId)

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

      <LeadDialog
        orgId={orgId}
        leadId={leadId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
