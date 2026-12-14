import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ShiftDto } from "../types.js"
import { ShiftDialog } from "./shift-dialog.js"

export type ShiftButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  shiftId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (shift: ShiftDto) => void
}

export function ShiftButton({
  orgId,
  shiftId,
  display = "text",
  className,
  onSuccess,
}: ShiftButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(shiftId)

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

      <ShiftDialog
        orgId={orgId}
        shiftId={shiftId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
