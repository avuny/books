import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ReviewDto } from "../types.js"
import { ReviewDialog } from "./review-dialog.js"

export type ReviewButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this review. Omitted: opens the create dialog. */
  review?: ReviewDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (review: ReviewDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  defaultOpen?: boolean
}

export function ReviewButton({
  orgId,
  review,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: ReviewButtonProps) {
  const { t } = useTranslation("performance")
  const [open, setOpen] = useState(defaultOpen ?? Boolean(review))
  const isUpdate = Boolean(review)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) onDone?.()
  }

  return (
    <>
      {isUpdate && display === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant={isUpdate ? "outline" : "default"}
          className={className}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <ReviewDialog
        orgId={orgId}
        reviewId={review?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
