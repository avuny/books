import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useChecklistInstance,
  useUpdateChecklistInstanceMutation,
} from "../onboarding-api.js"
import type { ChecklistInstanceDto } from "../types.js"
import { UpdateChecklistInstanceForm } from "./checklist-instance-form.js"
import {
  getUpdateChecklistInstanceDefaults,
  toUpdateChecklistInstanceInput,
  type UpdateChecklistInstanceFormValues,
} from "./checklist-instance-form-schema.js"
import { useChecklistInstanceFormCopy } from "./use-checklist-instance-form-copy.js"

export type UpdateChecklistInstanceProps = {
  orgId: string
  checklistInstanceId: string
  onSuccess?: (instance: ChecklistInstanceDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateChecklistInstance({
  orgId,
  checklistInstanceId,
  onSuccess,
}: UpdateChecklistInstanceProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { instance, isLoading, isError } = useChecklistInstance(
    orgId,
    checklistInstanceId,
  )
  const updateMutation = useUpdateChecklistInstanceMutation(orgId)
  const copy = useChecklistInstanceFormCopy("update")

  if (isLoading) return null
  if (isError || !instance) return null

  const handleSubmit = async (values: UpdateChecklistInstanceFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        instanceId: checklistInstanceId,
        data: toUpdateChecklistInstanceInput(values),
      })
      onSuccess?.(res.data as ChecklistInstanceDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateChecklistInstanceForm
      copy={copy}
      defaultValues={getUpdateChecklistInstanceDefaults(instance)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
