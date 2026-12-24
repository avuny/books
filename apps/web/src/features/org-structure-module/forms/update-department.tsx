import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeDepartment,
  useDepartment,
  useDepartmentNames,
  useEmployeeNames,
  useDepartmentOptionsSource,
  useHeadEmployeeOptionsSource,
  useUpdateDepartmentMutation,
} from "../org-structure-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { DepartmentDto } from "../types.js"
import { DepartmentForm } from "./department-form.js"
import {
  getUpdateDepartmentDefaults,
  toUpdateDepartmentInput,
  type DepartmentFormValues,
} from "./org-structure-form-schema.js"
import { useDepartmentFormCopy } from "./use-org-structure-form-copy.js"

export type UpdateDepartmentProps = {
  orgId: string
  departmentId: string
  onSuccess?: (department: DepartmentDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateDepartment({
  orgId,
  departmentId,
  onSuccess,
}: UpdateDepartmentProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { department, isLoading, error } = useDepartment(orgId, departmentId)
  const updateMutation = useUpdateDepartmentMutation(orgId)
  const copy = useDepartmentFormCopy("update")

  const parentSource = useDepartmentOptionsSource(orgId)
  const headSource = useHeadEmployeeOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getEmployeeName } = useEmployeeNames(orgId)
  const parentName = department?.parentId
    ? getDepartmentName(department.parentId)
    : null
  const headName = department?.headEmployeeId
    ? getEmployeeName(department.headEmployeeId)
    : null

  const handleSubmit = async (values: DepartmentFormValues) => {
    setServerError(null)
    try {
      const data = toUpdateDepartmentInput(values)

      const response = await updateMutation.mutateAsync({
        orgId,
        departmentId,
        data,
      })
      onSuccess?.(normalizeDepartment(response.data))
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

  if (!department) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <DepartmentForm
      copy={copy}
      defaultValues={getUpdateDepartmentDefaults(department)}
      parentSource={parentSource}
      parentCombobox={comboboxCopy}
      parentInitialOption={
        department.parentId && parentName
          ? { id: department.parentId, name: parentName }
          : null
      }
      headSource={headSource}
      headCombobox={comboboxCopy}
      headInitialOption={
        department.headEmployeeId && headName
          ? { id: department.headEmployeeId, name: headName }
          : null
      }

      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
