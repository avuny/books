import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ActivityDto, ActivityParentKind } from "../types.js"
import { CreateActivity } from "./create-activity.js"
import { UpdateActivity } from "./update-activity.js"

export type ActivityDialogProps = {
  orgId: string
  activityId?: string
  fixedParent?: { kind: ActivityParentKind; id: string } | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (activity: ActivityDto) => void
}

export function ActivityDialog({
  orgId,
  activityId,
  fixedParent,
  open,
  onOpenChange,
  onSuccess,
}: ActivityDialogProps) {
  const { t } = useTranslation("activity")
  const mode = activityId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (activity: ActivityDto) => {
    close()
    onSuccess?.(activity)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {activityId ? (
          <UpdateActivity
            key={activityId}
            orgId={orgId}
            activityId={activityId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateActivity
            orgId={orgId}
            fixedParent={fixedParent}
            onSuccess={handleSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
