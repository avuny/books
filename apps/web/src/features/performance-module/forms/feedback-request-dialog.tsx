import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { FeedbackRequestDto } from "../types.js"
import { CreateFeedbackRequest } from "./create-feedback-request.js"
import { RespondFeedbackRequest } from "./respond-feedback-request.js"

export type FeedbackRequestDialogProps = {
  orgId: string
  reviewId: string
  requestId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (request: FeedbackRequestDto) => void
}

export function FeedbackRequestDialog({
  orgId,
  reviewId,
  requestId,
  open,
  onOpenChange,
  onSuccess,
}: FeedbackRequestDialogProps) {
  const { t } = useTranslation("performance")
  const mode = requestId ? "respond" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (request: FeedbackRequestDto) => {
    close()
    onSuccess?.(request)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`feedbackRequest.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`feedbackRequest.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {requestId ? (
          <RespondFeedbackRequest
            key={requestId}
            orgId={orgId}
            reviewId={reviewId}
            requestId={requestId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateFeedbackRequest
            orgId={orgId}
            reviewId={reviewId}
            onSuccess={handleSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
