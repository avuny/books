import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { LeaveRequestDto } from "../types.js"
import { LeaveRequestDialog } from "./leave-request-dialog.js"

export type LeaveRequestButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  leaveRequestId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (request: LeaveRequestDto) => void
}

export function LeaveRequestButton({
  orgId,
  leaveRequestId,
  display = "text",
  className,
  onSuccess,
}: LeaveRequestButtonProps) {
  const { t } = useTranslation("leave")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(leaveRequestId)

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

      <LeaveRequestDialog
        orgId={orgId}
        leaveRequestId={leaveRequestId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
