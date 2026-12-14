import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { OpportunityDto } from "../types.js"
import { OpportunityDialog } from "./opportunity-dialog.js"

export type OpportunityButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  opportunityId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (opportunity: OpportunityDto) => void
}

export function OpportunityButton({
  orgId,
  opportunityId,
  display = "text",
  className,
  onSuccess,
}: OpportunityButtonProps) {
  const { t } = useTranslation("opportunity")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(opportunityId)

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

      <OpportunityDialog
        orgId={orgId}
        opportunityId={opportunityId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
