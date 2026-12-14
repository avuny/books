import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ReviewDto } from "../types.js"
import { CreateReview } from "./create-review.js"
import { UpdateReview } from "./update-review.js"

export type ReviewDialogProps = {
  orgId: string
  reviewId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (review: ReviewDto) => void
}

export function ReviewDialog({
  orgId,
  reviewId,
  open,
  onOpenChange,
  onSuccess,
}: ReviewDialogProps) {
  const { t } = useTranslation("performance")
  const mode = reviewId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (review: ReviewDto) => {
    close()
    onSuccess?.(review)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`review.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`review.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {reviewId ? (
          <UpdateReview
            key={reviewId}
            orgId={orgId}
            reviewId={reviewId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateReview orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
