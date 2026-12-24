import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { JobOpeningDto } from "../types.js"
import { CreateJobOpening } from "./create-job-opening.js"
import { UpdateJobOpening } from "./update-job-opening.js"

export type JobOpeningDialogProps = {
  orgId: string
  jobOpeningId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (opening: JobOpeningDto) => void
}

export function JobOpeningDialog({
  orgId,
  jobOpeningId,
  open,
  onOpenChange,
  onSuccess,
}: JobOpeningDialogProps) {
  const { t } = useTranslation("recruitment")
  const mode = jobOpeningId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (opening: JobOpeningDto) => {
    close()
    onSuccess?.(opening)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`jobOpening.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`jobOpening.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {jobOpeningId ? (
          <UpdateJobOpening
            key={jobOpeningId}
            orgId={orgId}
            jobOpeningId={jobOpeningId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateJobOpening orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
