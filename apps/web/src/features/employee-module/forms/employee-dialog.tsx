import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { EmployeeDto } from "../types.js"
import { CreateEmployee } from "./create-employee.js"
import { UpdateEmployee } from "./update-employee.js"

export type EmployeeDialogProps = {
  orgId: string
  employeeId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (employee: EmployeeDto) => void
}

export function EmployeeDialog({
  orgId,
  employeeId,
  open,
  onOpenChange,
  onSuccess,
}: EmployeeDialogProps) {
  const { t } = useTranslation("employee")
  const mode = employeeId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (employee: EmployeeDto) => {
    close()
    onSuccess?.(employee)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {employeeId ? (
          <UpdateEmployee
            key={employeeId}
            orgId={orgId}
            employeeId={employeeId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateEmployee orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
