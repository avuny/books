import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { InterviewDto } from "../types.js"
import { CreateInterview } from "./create-interview.js"
import { UpdateInterview } from "./update-interview.js"

export type InterviewDialogProps = {
  orgId: string
  applicationId?: string
  interviewId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (interview: InterviewDto) => void
}

export function InterviewDialog({
  orgId,
  applicationId,
  interviewId,
  open,
  onOpenChange,
  onSuccess,
}: InterviewDialogProps) {
  const { t } = useTranslation("recruitment")
  const mode = interviewId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (interview: InterviewDto) => {
    close()
    onSuccess?.(interview)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`interview.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`interview.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {interviewId ? (
          <UpdateInterview
            key={interviewId}
            orgId={orgId}
            interviewId={interviewId}
            onSuccess={handleSuccess}
          />
        ) : applicationId ? (
          <CreateInterview
            orgId={orgId}
            applicationId={applicationId}
            onSuccess={handleSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
