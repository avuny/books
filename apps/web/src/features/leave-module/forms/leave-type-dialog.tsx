import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { LeaveTypeDto } from "../types.js"
import { CreateLeaveType } from "./create-leave-type.js"
import { UpdateLeaveType } from "./update-leave-type.js"

export type LeaveTypeDialogProps = {
  orgId: string
  leaveTypeId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (leaveType: LeaveTypeDto) => void
}

export function LeaveTypeDialog({
  orgId,
  leaveTypeId,
  open,
  onOpenChange,
  onSuccess,
}: LeaveTypeDialogProps) {
  const { t } = useTranslation("leave")
  const mode = leaveTypeId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (leaveType: LeaveTypeDto) => {
    close()
    onSuccess?.(leaveType)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`leaveTypes.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`leaveTypes.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {leaveTypeId ? (
          <UpdateLeaveType
            key={leaveTypeId}
            orgId={orgId}
            leaveTypeId={leaveTypeId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateLeaveType orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
