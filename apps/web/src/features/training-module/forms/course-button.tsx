
import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { CourseDto } from "../types.js"
import { CourseDialog } from "./course-dialog.js"

export type CourseButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this course. Omitted: opens the create dialog. */
  course?: CourseDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (course: CourseDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  /**
   * Open on mount. List edit flows mount this button only after Edit
   * is clicked and pass defaultOpen + onDone; a persistently rendered
   * button (details page) must never pass it, or the update dialog
   * opens on every page load (reader B section 9.1).
   */
  defaultOpen?: boolean
}

export function CourseButton({
  orgId,
  course,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: CourseButtonProps) {
  const { t } = useTranslation("training")
  const [open, setOpen] = useState(defaultOpen ?? false)
  const isUpdate = Boolean(course)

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

      <CourseDialog
        orgId={orgId}
        courseId={course?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
