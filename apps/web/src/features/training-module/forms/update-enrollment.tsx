
import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useEnrollment,
  useUpdateEnrollmentMutation,
} from "../training-api.js"
import type { EnrollmentDto } from "../types.js"
import { UpdateEnrollmentForm } from "./enrollment-form.js"
import {
  getUpdateEnrollmentDefaults,
  toUpdateEnrollmentInput,
  type UpdateEnrollmentFormValues,
} from "./enrollment-form-schema.js"
import { useEnrollmentFormCopy } from "./use-enrollment-form-copy.js"

export type UpdateEnrollmentProps = {
  orgId: string
  enrollmentId: string
  onSuccess?: (enrollment: EnrollmentDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateEnrollment({
  orgId,
  enrollmentId,
  onSuccess,
}: UpdateEnrollmentProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { enrollment, isLoading, isError } = useEnrollment(orgId, enrollmentId)
  const updateMutation = useUpdateEnrollmentMutation(orgId)
  const copy = useEnrollmentFormCopy("update", enrollment?.status ?? "ENROLLED")

  if (isLoading) return null
  if (isError || !enrollment) return null

  const handleSubmit = async (values: UpdateEnrollmentFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        enrollmentId,
        data: toUpdateEnrollmentInput(values),
      })
      onSuccess?.(res.data as EnrollmentDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateEnrollmentForm
      copy={copy}
      defaultValues={getUpdateEnrollmentDefaults(enrollment)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
