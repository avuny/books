import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ShiftAssignmentDto } from "../types.js"
import { CreateShiftAssignment } from "./create-shift-assignment.js"
import { UpdateShiftAssignment } from "./update-shift-assignment.js"

export type ShiftAssignmentDialogProps = {
  orgId: string
  assignmentId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (assignment: ShiftAssignmentDto) => void
}

export function ShiftAssignmentDialog({
  orgId,
  assignmentId,
  open,
  onOpenChange,
  onSuccess,
}: ShiftAssignmentDialogProps) {
  const { t } = useTranslation("attendance")
  const mode = assignmentId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (assignment: ShiftAssignmentDto) => {
    close()
    onSuccess?.(assignment)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`shiftAssignment.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`shiftAssignment.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {assignmentId ? (
          <UpdateShiftAssignment
            key={assignmentId}
            orgId={orgId}
            assignmentId={assignmentId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateShiftAssignment orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
