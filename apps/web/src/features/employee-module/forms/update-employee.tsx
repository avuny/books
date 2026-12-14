import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeEmployee,
  useEmployee,
  useEmployeeAbilities,
  useEmployeeNames,
  useEmployeeManagerOptions,
  useUpdateEmployeeMutation,
} from "../employee-api.js"
import { allowedStatusOptions } from "../lib/employee-transitions.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { EmployeeDto } from "../types.js"
import { EmployeeForm } from "./employee-form.js"
import {
  getUpdateEmployeeDefaults,
  toUpdateEmployeeInput,
  type EmployeeFormValues,
} from "./employee-form-schema.js"
import { useEmployeeFormCopy } from "./use-employee-form-copy.js"

export type UpdateEmployeeProps = {
  orgId: string
  employeeId: string
  onSuccess?: (employee: EmployeeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateEmployee({ orgId, employeeId, onSuccess }: UpdateEmployeeProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { employee, isLoading, error } = useEmployee(orgId, employeeId)
  const updateMutation = useUpdateEmployeeMutation(orgId)
  const abilities = useEmployeeAbilities(orgId)
  const copy = useEmployeeFormCopy(
    "update",
    employee ? allowedStatusOptions(employee.status) : [],
  )
  const managerSource = useEmployeeManagerOptions(orgId)
  const managerCombobox = useAsyncComboboxCopy()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const managerName = employee?.managerId
    ? getEmployeeName(employee.managerId)
    : null

  const handleSubmit = async (values: EmployeeFormValues) => {
    setServerError(null)
    try {
      const data = toUpdateEmployeeInput(values)
      if (!abilities.canReadSensitive) {
        // Never let an edit from a caller who cannot read sensitive fields
        // clear them: the form locked those fields, so drop them here too.
        data.nationalId = undefined
        data.birthDate = undefined
      }
      const response = await updateMutation.mutateAsync({
        orgId,
        employeeId,
        data,
      })
      onSuccess?.(normalizeEmployee(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <div className="grid gap-4" aria-busy>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    )
  }

  if (!employee) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <EmployeeForm
      copy={copy}
      defaultValues={getUpdateEmployeeDefaults(employee)}
      managerSource={managerSource}
      managerCombobox={managerCombobox}
      managerInitialOption={
        employee.managerId && managerName
          ? { id: employee.managerId, name: managerName }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      sensitiveLocked={!abilities.canReadSensitive}
      errorMessage={serverError}
    />
  )
}
