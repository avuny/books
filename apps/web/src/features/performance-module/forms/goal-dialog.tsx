import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { GoalDto } from "../types.js"
import { CreateGoal } from "./create-goal.js"
import { UpdateGoal } from "./update-goal.js"

export type GoalDialogProps = {
  orgId: string
  goalId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (goal: GoalDto) => void
}

export function GoalDialog({
  orgId,
  goalId,
  open,
  onOpenChange,
  onSuccess,
}: GoalDialogProps) {
  const { t } = useTranslation("performance")
  const mode = goalId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (goal: GoalDto) => {
    close()
    onSuccess?.(goal)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`goal.${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`goal.${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {goalId ? (
          <UpdateGoal
            key={goalId}
            orgId={orgId}
            goalId={goalId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateGoal orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
