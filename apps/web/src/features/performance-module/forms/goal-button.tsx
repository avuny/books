import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { GoalDto } from "../types.js"
import { GoalDialog } from "./goal-dialog.js"

export type GoalButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this goal. Omitted: opens the create dialog. */
  goal?: GoalDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (goal: GoalDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  defaultOpen?: boolean
}

export function GoalButton({
  orgId,
  goal,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: GoalButtonProps) {
  const { t } = useTranslation("performance")
  const [open, setOpen] = useState(defaultOpen ?? Boolean(goal))
  const isUpdate = Boolean(goal)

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

      <GoalDialog
        orgId={orgId}
        goalId={goal?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
