
import type { ReactNode } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

export type TrainingConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Already-translated copy. */
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  isPending?: boolean
  destructive?: boolean
  /**
   * Already-localized server refusal, rendered INSIDE the dialog so
   * it stays reachable while the modal is open (a page-level alert
   * sibling sits behind the modal — reader B section 9.1).
   */
  errorMessage?: string | null
  /** Extra dialog body (a reason field, a run result). */
  children?: ReactNode
}

/**
 * Confirm dialog for training lifecycle actions (delete, cancel,
 * revoke, reminder run). Pure view: copy and behavior come from the
 * container; the server refusal renders inside the dialog.
 */
export function TrainingConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  isPending = false,
  destructive = true,
  errorMessage,
  children,
}: TrainingConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {children}

        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            loading={isPending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
