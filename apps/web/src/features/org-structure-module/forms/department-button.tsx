import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { DepartmentDto } from "../types.js"
import { DepartmentDialog } from "./department-dialog.js"

export type DepartmentButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  departmentId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (department: DepartmentDto) => void
}

export function DepartmentButton({
  orgId,
  departmentId,
  display = "text",
  className,
  onSuccess,
}: DepartmentButtonProps) {
  const { t } = useTranslation("org-structure")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(departmentId)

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

      <DepartmentDialog
        orgId={orgId}
        departmentId={departmentId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
