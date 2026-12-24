import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { CourseDto } from "../types.js"
import { CreateCourse } from "./create-course.js"
import { UpdateCourse } from "./update-course.js"

export type CourseDialogProps = {
  orgId: string
  courseId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (course: CourseDto) => void
}

export function CourseDialog({
  orgId,
  courseId,
  open,
  onOpenChange,
  onSuccess,
}: CourseDialogProps) {
  const { t } = useTranslation("training")
  const mode = courseId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (course: CourseDto) => {
    close()
    onSuccess?.(course)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`course.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`course.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {courseId ? (
          <UpdateCourse
            key={courseId}
            orgId={orgId}
            courseId={courseId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateCourse orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
