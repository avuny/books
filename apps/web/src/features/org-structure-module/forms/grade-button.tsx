import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { GradeDto } from "../types.js"
import { GradeDialog } from "./grade-dialog.js"

export type GradeButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  gradeId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (grade: GradeDto) => void
}

export function GradeButton({
  orgId,
  gradeId,
  display = "text",
  className,
  onSuccess,
}: GradeButtonProps) {
  const { t } = useTranslation("org-structure")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(gradeId)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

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

      <GradeDialog
        orgId={orgId}
        gradeId={gradeId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
