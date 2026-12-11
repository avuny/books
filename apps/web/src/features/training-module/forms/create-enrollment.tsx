
import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCreateEnrollmentMutation,
  useTrainingEmployeeOptions,
  useTrainingSessionOptions,
} from "../training-api.js"
import type { EnrollmentDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { EnrollmentForm } from "./enrollment-form.js"
import {
  getCreateEnrollmentDefaults,
  toCreateEnrollmentInput,
  type EnrollmentFormValues,
} from "./enrollment-form-schema.js"
import { useEnrollmentFormCopy } from "./use-enrollment-form-copy.js"

export type CreateEnrollmentProps = {
  orgId: string
  initialSessionId?: string
  onSuccess?: (enrollment: EnrollmentDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Capacity, duplicate and inactive-employee refusals
// (HR_TRAINING_SESSION_FULL and friends) render inside the dialog
// through the form-level alert.
export function CreateEnrollment({
  orgId,
  initialSessionId,
  onSuccess,
}: CreateEnrollmentProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateEnrollmentMutation(orgId)
  const copy = useEnrollmentFormCopy("create")
  const sessionSource = useTrainingSessionOptions(orgId)
  const employeeSource = useTrainingEmployeeOptions(orgId)
  const combobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: EnrollmentFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateEnrollmentInput(values),
      })
      onSuccess?.(res.data as EnrollmentDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <EnrollmentForm
      copy={copy}
      defaultValues={getCreateEnrollmentDefaults(initialSessionId)}
      sessionSource={sessionSource}
      sessionCombobox={combobox}
      employeeSource={employeeSource}
      employeeCombobox={combobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
