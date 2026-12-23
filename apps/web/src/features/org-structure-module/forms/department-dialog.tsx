import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { DepartmentDto } from "../types.js"
import { CreateDepartment } from "./create-department.js"
import { UpdateDepartment } from "./update-department.js"

export type DepartmentDialogProps = {
  orgId: string
  departmentId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (department: DepartmentDto) => void
}

export function DepartmentDialog({
  orgId,
  departmentId,
  open,
  onOpenChange,
  onSuccess,
}: DepartmentDialogProps) {
  const { t } = useTranslation("org-structure")
  const mode = departmentId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (department: DepartmentDto) => {
    close()
    onSuccess?.(department)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`department.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`department.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {departmentId ? (
          <UpdateDepartment
            key={departmentId}
            orgId={orgId}
            departmentId={departmentId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateDepartment orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
