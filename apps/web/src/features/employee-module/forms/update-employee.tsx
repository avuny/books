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
import {
  useBranchNames,
  useBranchOptionsSource,
  useDepartmentNames,
  useDepartmentOptionsSource,
  usePositionNames,
  usePositionOptionsSource,
} from "../../lib/options/use-org-structure-options-sources.js"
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
export function UpdateEmployee({
  orgId,
  employeeId,
  onSuccess,
}: UpdateEmployeeProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { employee, isLoading, error } = useEmployee(orgId, employeeId)
  const updateMutation = useUpdateEmployeeMutation(orgId)
  const abilities = useEmployeeAbilities(orgId)
  const copy = useEmployeeFormCopy(
    "update",
    employee ? allowedStatusOptions(employee.status) : []
  )
  const managerSource = useEmployeeManagerOptions(orgId)
  const managerCombobox = useAsyncComboboxCopy()
  const departmentSource = useDepartmentOptionsSource(orgId)
  const positionSource = usePositionOptionsSource(orgId)
  const branchSource = useBranchOptionsSource(orgId)
  const orgStructureCombobox = useAsyncComboboxCopy()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getPositionName } = usePositionNames(orgId)
  const { getBranchName } = useBranchNames(orgId)
  const { getEmployeeName } = useEmployeeNames(orgId)
  const managerName = employee?.managerId
    ? getEmployeeName(employee.managerId)
    : null
  const departmentName = employee?.departmentId
    ? getDepartmentName(employee.departmentId)
    : null
  const positionName = employee?.positionId
    ? getPositionName(employee.positionId)
    : null
  const branchName = employee?.branchId
    ? getBranchName(employee.branchId)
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
      departmentSource={departmentSource}
      positionSource={positionSource}
      branchSource={branchSource}
      orgStructureCombobox={orgStructureCombobox}
      departmentInitialOption={
        employee.departmentId && departmentName
          ? { id: employee.departmentId, name: departmentName }
          : null
      }
      positionInitialOption={
        employee.positionId && positionName
          ? { id: employee.positionId, name: positionName }
          : null
      }
      branchInitialOption={
        employee.branchId && branchName
          ? { id: employee.branchId, name: branchName }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      sensitiveLocked={!abilities.canReadSensitive}
      errorMessage={serverError}
    />
  )
}
