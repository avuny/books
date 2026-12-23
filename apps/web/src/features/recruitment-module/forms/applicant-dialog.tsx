import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ApplicantDto } from "../types.js"
import { CreateApplicant } from "./create-applicant.js"
import { UpdateApplicant } from "./update-applicant.js"

export type ApplicantDialogProps = {
  orgId: string
  applicantId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (applicant: ApplicantDto) => void
}

export function ApplicantDialog({
  orgId,
  applicantId,
  open,
  onOpenChange,
  onSuccess,
}: ApplicantDialogProps) {
  const { t } = useTranslation("recruitment")
  const mode = applicantId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (applicant: ApplicantDto) => {
    close()
    onSuccess?.(applicant)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`applicant.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`applicant.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {applicantId ? (
          <UpdateApplicant
            key={applicantId}
            orgId={orgId}
            applicantId={applicantId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateApplicant orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
