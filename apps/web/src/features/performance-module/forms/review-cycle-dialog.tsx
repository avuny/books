import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { ReviewCycleDto } from "../types.js"
import { CreateReviewCycle } from "./create-review-cycle.js"
import { UpdateReviewCycle } from "./update-review-cycle.js"

export type ReviewCycleDialogProps = {
  orgId: string
  cycleId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (cycle: ReviewCycleDto) => void
}

export function ReviewCycleDialog({
  orgId,
  cycleId,
  open,
  onOpenChange,
  onSuccess,
}: ReviewCycleDialogProps) {
  const { t } = useTranslation("performance")
  const mode = cycleId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (cycle: ReviewCycleDto) => {
    close()
    onSuccess?.(cycle)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`reviewCycle.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`reviewCycle.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {cycleId ? (
          <UpdateReviewCycle
            key={cycleId}
            orgId={orgId}
            cycleId={cycleId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateReviewCycle orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
