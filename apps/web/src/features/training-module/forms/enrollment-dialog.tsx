import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { EnrollmentDto } from "../types.js"
import { CreateEnrollment } from "./create-enrollment.js"
import { UpdateEnrollment } from "./update-enrollment.js"

export type EnrollmentDialogProps = {
  orgId: string
  enrollmentId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (enrollment: EnrollmentDto) => void
  initialSessionId?: string
}

export function EnrollmentDialog({
  orgId,
  enrollmentId,
  open,
  onOpenChange,
  onSuccess,
  initialSessionId,
}: EnrollmentDialogProps) {
  const { t } = useTranslation("training")
  const mode = enrollmentId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (enrollment: EnrollmentDto) => {
    close()
    onSuccess?.(enrollment)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`enrollment.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`enrollment.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {enrollmentId ? (
          <UpdateEnrollment
            key={enrollmentId}
            orgId={orgId}
            enrollmentId={enrollmentId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateEnrollment
            orgId={orgId}
            onSuccess={handleSuccess}
            initialSessionId={initialSessionId}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
