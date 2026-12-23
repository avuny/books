import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { PositionDto } from "../types.js"
import { CreatePosition } from "./create-position.js"
import { UpdatePosition } from "./update-position.js"

export type PositionDialogProps = {
  orgId: string
  positionId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (position: PositionDto) => void
}

export function PositionDialog({
  orgId,
  positionId,
  open,
  onOpenChange,
  onSuccess,
}: PositionDialogProps) {
  const { t } = useTranslation("org-structure")
  const mode = positionId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (position: PositionDto) => {
    close()
    onSuccess?.(position)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`position.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`position.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {positionId ? (
          <UpdatePosition
            key={positionId}
            orgId={orgId}
            positionId={positionId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreatePosition orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
