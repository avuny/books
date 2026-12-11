import { useState } from "react"
import { MessageSquarePlus, Pencil } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { FeedbackRequestDto } from "../types.js"
import { FeedbackRequestDialog } from "./feedback-request-dialog.js"

export type FeedbackRequestButtonProps = {
  orgId: string
  reviewId: string
  /** Given: opens the respond dialog for this request. Omitted: opens the create dialog. */
  request?: FeedbackRequestDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (request: FeedbackRequestDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  defaultOpen?: boolean
}

export function FeedbackRequestButton({
  orgId,
  reviewId,
  request,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: FeedbackRequestButtonProps) {
  const { t } = useTranslation("performance")
  const [open, setOpen] = useState(defaultOpen ?? Boolean(request))
  const isRespond = Boolean(request)

  const label = isRespond ? t("actions.respond") : t("actions.create")
  const Icon = isRespond ? Pencil : MessageSquarePlus

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) onDone?.()
  }

  return (
    <>
      {isRespond && display === "icon" ? (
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
          variant={isRespond ? "outline" : "default"}
          className={className}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <FeedbackRequestDialog
        orgId={orgId}
        reviewId={reviewId}
        requestId={request?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
