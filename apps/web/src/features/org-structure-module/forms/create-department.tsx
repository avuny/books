import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeDepartment,
  useCreateDepartmentMutation,
  useDepartmentOptionsSource,
  useHeadEmployeeOptionsSource,
} from "../org-structure-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { DepartmentDto } from "../types.js"
import { DepartmentForm } from "./department-form.js"
import {
  getCreateDepartmentDefaults,
  toCreateDepartmentInput,
  type DepartmentFormValues,
} from "./org-structure-form-schema.js"
import { useDepartmentFormCopy } from "./use-org-structure-form-copy.js"

export type CreateDepartmentProps = {
  orgId: string
  onSuccess?: (department: DepartmentDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateDepartment({ orgId, onSuccess }: CreateDepartmentProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateDepartmentMutation(orgId)
  const copy = useDepartmentFormCopy("create")

  const parentSource = useDepartmentOptionsSource(orgId)
  const headSource = useHeadEmployeeOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  const handleSubmit = async (values: DepartmentFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateDepartmentInput(values),
      })
      onSuccess?.(normalizeDepartment(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <DepartmentForm
      copy={copy}
      defaultValues={getCreateDepartmentDefaults()}
      parentSource={parentSource}
      parentCombobox={comboboxCopy}
      headSource={headSource}
      headCombobox={comboboxCopy}

      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
