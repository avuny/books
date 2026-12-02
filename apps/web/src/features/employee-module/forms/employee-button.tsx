import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { EmployeeDto } from "../types.js"
import { EmployeeDialog } from "./employee-dialog.js"

export type EmployeeButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  employeeId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (employee: EmployeeDto) => void
}

export function EmployeeButton({
  orgId,
  employeeId,
  display = "text",
  className,
  onSuccess,
}: EmployeeButtonProps) {
  const { t } = useTranslation("employee")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(employeeId)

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

      <EmployeeDialog
        orgId={orgId}
        employeeId={employeeId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
