import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ShiftDto } from "../types.js"
import { CreateShift } from "./create-shift.js"
import { UpdateShift } from "./update-shift.js"

export type ShiftDialogProps = {
  orgId: string
  shiftId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (shift: ShiftDto) => void
}

export function ShiftDialog({
  orgId,
  shiftId,
  open,
  onOpenChange,
  onSuccess,
}: ShiftDialogProps) {
  const { t } = useTranslation("attendance")
  const mode = shiftId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (shift: ShiftDto) => {
    close()
    onSuccess?.(shift)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`shift.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`shift.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {shiftId ? (
          <UpdateShift
            key={shiftId}
            orgId={orgId}
            shiftId={shiftId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateShift orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
