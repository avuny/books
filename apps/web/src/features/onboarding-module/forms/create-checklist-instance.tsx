import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCreateChecklistInstanceMutation,
  useTemplateOptions,
} from "../onboarding-api.js"
import type { ChecklistInstanceDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import { ChecklistInstanceForm } from "./checklist-instance-form.js"
import {
  getCreateChecklistInstanceDefaults,
  toCreateChecklistInstanceInput,
  type ChecklistInstanceFormValues,
} from "./checklist-instance-form-schema.js"
import { useChecklistInstanceFormCopy } from "./use-checklist-instance-form-copy.js"

export type CreateChecklistInstanceProps = {
  orgId: string
  onSuccess?: (instance: ChecklistInstanceDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateChecklistInstance({
  orgId,
  onSuccess,
}: CreateChecklistInstanceProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateChecklistInstanceMutation(orgId)
  const copy = useChecklistInstanceFormCopy("create")
  const templateSource = useTemplateOptions(orgId)
  const templateCombobox = useAsyncComboboxCopy()
  const employeeSource = useEmployeeOptionsSource(orgId)
  const employeeCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: ChecklistInstanceFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateChecklistInstanceInput(values),
      })
      onSuccess?.(res.data as ChecklistInstanceDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ChecklistInstanceForm
      copy={copy}
      defaultValues={getCreateChecklistInstanceDefaults()}
      templateSource={templateSource}
      templateCombobox={templateCombobox}
      employeeSource={employeeSource}
      employeeCombobox={employeeCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
