import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import {
  normalizeEmployee,
  useTerminateEmployeeMutation,
} from "../employee-api.js"
import { getEmployeeDisplayName } from "../lib/employee-preview.js"
import type { EmployeeDto, TerminateEmployeeInput } from "../types.js"
import { TerminateEmployeeForm } from "./terminate-employee-form.js"

export type TerminateEmployeeDialogProps = {
  orgId: string
  employee: EmployeeDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (employee: EmployeeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function TerminateEmployeeDialog({
  orgId,
  employee,
  open,
  onOpenChange,
  onSuccess,
}: TerminateEmployeeDialogProps) {
  const { t } = useTranslation("employee")
  const [serverError, setServerError] = useState<string | null>(null)
  const terminateMutation = useTerminateEmployeeMutation(orgId)
  const close = () => onOpenChange(false)
  const displayName = getEmployeeDisplayName(employee)

  const handleSubmit = async (values: TerminateEmployeeInput) => {
    setServerError(null)
    try {
      const response = await terminateMutation.mutateAsync({
        orgId,
        employeeId: employee.id,
        data: values,
      })
      close()
      onSuccess?.(normalizeEmployee(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("terminate.title")}</DialogTitle>
          <DialogDescription>
            {t("terminate.description", { name: displayName })}
          </DialogDescription>
        </DialogHeader>

        <TerminateEmployeeForm
          copy={{
            title: t("terminate.title"),
            description: t("terminate.description", { name: displayName }),
            reason: {
              label: t("fields.terminationReason.label"),
              placeholder: t("fields.terminationReason.placeholder"),
            },
            submitLabel: t("terminate.submitLabel"),
            submittingLabel: t("terminate.submittingLabel"),
          }}
          onSubmit={handleSubmit}
          isPending={terminateMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
