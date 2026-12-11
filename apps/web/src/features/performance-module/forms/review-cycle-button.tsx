import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ReviewCycleDto } from "../types.js"
import { ReviewCycleDialog } from "./review-cycle-dialog.js"

export type ReviewCycleButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this cycle. Omitted: opens the create dialog. */
  cycle?: ReviewCycleDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (cycle: ReviewCycleDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  defaultOpen?: boolean
}

export function ReviewCycleButton({
  orgId,
  cycle,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: ReviewCycleButtonProps) {
  const { t } = useTranslation("performance")
  const [open, setOpen] = useState(defaultOpen ?? Boolean(cycle))
  const isUpdate = Boolean(cycle)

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

      <ReviewCycleDialog
        orgId={orgId}
        cycleId={cycle?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
