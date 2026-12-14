import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { PositionDto } from "../types.js"
import { PositionDialog } from "./position-dialog.js"

export type PositionButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  positionId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (position: PositionDto) => void
}

export function PositionButton({
  orgId,
  positionId,
  display = "text",
  className,
  onSuccess,
}: PositionButtonProps) {
  const { t } = useTranslation("org-structure")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(positionId)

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

      <PositionDialog
        orgId={orgId}
        positionId={positionId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
