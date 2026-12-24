import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { TrainingSessionDto } from "../types.js"
import { CreateSession } from "./create-session.js"
import { UpdateSession } from "./update-session.js"

export type SessionDialogProps = {
  orgId: string
  sessionId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (session: TrainingSessionDto) => void
  initialCourseId?: string
}

export function SessionDialog({
  orgId,
  sessionId,
  open,
  onOpenChange,
  onSuccess,
  initialCourseId,
}: SessionDialogProps) {
  const { t } = useTranslation("training")
  const mode = sessionId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (session: TrainingSessionDto) => {
    close()
    onSuccess?.(session)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`session.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`session.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {sessionId ? (
          <UpdateSession
            key={sessionId}
            orgId={orgId}
            sessionId={sessionId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateSession
            orgId={orgId}
            onSuccess={handleSuccess}
            initialCourseId={initialCourseId}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
