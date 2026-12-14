import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ShiftAssignmentDto } from "../types.js"
import { ShiftAssignmentDialog } from "./shift-assignment-dialog.js"

export type ShiftAssignmentButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  assignmentId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (assignment: ShiftAssignmentDto) => void
}

export function ShiftAssignmentButton({
  orgId,
  assignmentId,
  display = "text",
  className,
  onSuccess,
}: ShiftAssignmentButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(assignmentId)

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

      <ShiftAssignmentDialog
        orgId={orgId}
        assignmentId={assignmentId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
