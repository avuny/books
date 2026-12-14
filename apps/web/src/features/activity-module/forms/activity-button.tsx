import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ActivityDto, ActivityParentKind } from "../types.js"
import { ActivityDialog } from "./activity-dialog.js"

export type ActivityButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  activityId?: string
  /** When creating, fix the parent and hide its picker. */
  fixedParent?: { kind: ActivityParentKind; id: string } | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (activity: ActivityDto) => void
}

export function ActivityButton({
  orgId,
  activityId,
  fixedParent,
  display = "text",
  className,
  onSuccess,
}: ActivityButtonProps) {
  const { t } = useTranslation("activity")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(activityId)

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

      <ActivityDialog
        orgId={orgId}
        activityId={activityId}
        fixedParent={fixedParent}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
