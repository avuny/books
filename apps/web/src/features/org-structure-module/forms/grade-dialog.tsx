import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { GradeDto } from "../types.js"
import { CreateGrade } from "./create-grade.js"
import { UpdateGrade } from "./update-grade.js"

export type GradeDialogProps = {
  orgId: string
  gradeId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (grade: GradeDto) => void
}

export function GradeDialog({
  orgId,
  gradeId,
  open,
  onOpenChange,
  onSuccess,
}: GradeDialogProps) {
  const { t } = useTranslation("org-structure")
  const mode = gradeId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (grade: GradeDto) => {
    close()
    onSuccess?.(grade)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`grade.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`grade.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {gradeId ? (
          <UpdateGrade
            key={gradeId}
            orgId={orgId}
            gradeId={gradeId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateGrade orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
