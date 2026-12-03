import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { LeaveTypeDto } from "../types.js"
import { LeaveTypeDialog } from "./leave-type-dialog.js"

export type LeaveTypeButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  leaveTypeId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (leaveType: LeaveTypeDto) => void
}

export function LeaveTypeButton({
  orgId,
  leaveTypeId,
  display = "text",
  className,
  onSuccess,
}: LeaveTypeButtonProps) {
  const { t } = useTranslation("leave")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(leaveTypeId)

  const label = isUpdate
    ? t("actions.edit")
    : t("leaveTypes.create.title")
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

      <LeaveTypeDialog
        orgId={orgId}
        leaveTypeId={leaveTypeId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
