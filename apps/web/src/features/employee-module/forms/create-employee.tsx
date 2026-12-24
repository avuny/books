import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeEmployee,
  useCreateEmployeeMutation,
  useEmployeeAbilities,
  useEmployeeManagerOptions,
} from "../employee-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import {
  useBranchOptionsSource,
  useDepartmentOptionsSource,
  usePositionOptionsSource,
} from "../../lib/options/use-org-structure-options-sources.js"
import type { EmployeeDto } from "../types.js"
import { EmployeeForm } from "./employee-form.js"
import {
  getCreateEmployeeDefaults,
  toCreateEmployeeInput,
  type EmployeeFormValues,
} from "./employee-form-schema.js"
import { useEmployeeFormCopy } from "./use-employee-form-copy.js"

export type CreateEmployeeProps = {
  orgId: string
  onSuccess?: (employee: EmployeeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateEmployee({ orgId, onSuccess }: CreateEmployeeProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateEmployeeMutation(orgId)
  const copy = useEmployeeFormCopy("create")
  const managerSource = useEmployeeManagerOptions(orgId)
  const managerCombobox = useAsyncComboboxCopy()
  const departmentSource = useDepartmentOptionsSource(orgId)
  const positionSource = usePositionOptionsSource(orgId)
  const branchSource = useBranchOptionsSource(orgId)
  const orgStructureCombobox = useAsyncComboboxCopy()
  const abilities = useEmployeeAbilities(orgId)

  const handleSubmit = async (values: EmployeeFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateEmployeeInput(values),
      })
      onSuccess?.(normalizeEmployee(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <EmployeeForm
      copy={copy}
      defaultValues={getCreateEmployeeDefaults()}
      managerSource={managerSource}
      managerCombobox={managerCombobox}
      departmentSource={departmentSource}
      positionSource={positionSource}
      branchSource={branchSource}
      orgStructureCombobox={orgStructureCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      sensitiveLocked={!abilities.canReadSensitive}
      errorMessage={serverError}
    />
  )
}
