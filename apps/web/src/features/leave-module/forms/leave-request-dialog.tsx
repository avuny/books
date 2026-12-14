import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { LeaveRequestDto } from "../types.js"
import { CreateLeaveRequest } from "./create-leave-request.js"
import { UpdateLeaveRequest } from "./update-leave-request.js"

export type LeaveRequestDialogProps = {
  orgId: string
  leaveRequestId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (request: LeaveRequestDto) => void
}

export function LeaveRequestDialog({
  orgId,
  leaveRequestId,
  open,
  onOpenChange,
  onSuccess,
}: LeaveRequestDialogProps) {
  const { t } = useTranslation("leave")
  const mode = leaveRequestId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (request: LeaveRequestDto) => {
    close()
    onSuccess?.(request)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {leaveRequestId ? (
          <UpdateLeaveRequest
            key={leaveRequestId}
            orgId={orgId}
            leaveRequestId={leaveRequestId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateLeaveRequest orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
