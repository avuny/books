import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useApplicant,
  useUpdateApplicantMutation,
} from "../recruitment-api.js"
import type { ApplicantDto } from "../types.js"
import { ApplicantForm } from "./applicant-form.js"
import {
  getUpdateApplicantDefaults,
  toUpdateApplicantInput,
  type ApplicantFormValues,
} from "./applicant-form-schema.js"
import {
  useApplicantFormCopy,
  useApplicantSourceOptions,
} from "./use-applicant-form-copy.js"

export type UpdateApplicantProps = {
  orgId: string
  applicantId: string
  onSuccess?: (applicant: ApplicantDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateApplicant({
  orgId,
  applicantId,
  onSuccess,
}: UpdateApplicantProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { applicant, isLoading, isError } = useApplicant(orgId, applicantId)
  const updateMutation = useUpdateApplicantMutation(orgId)
  const copy = useApplicantFormCopy("update")
  const sourceOptions = useApplicantSourceOptions()

  if (isLoading) return null
  if (isError || !applicant) return null

  const handleSubmit = async (values: ApplicantFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        applicantId,
        data: toUpdateApplicantInput(values),
      })
      onSuccess?.(res.data as ApplicantDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ApplicantForm
      copy={copy}
      defaultValues={getUpdateApplicantDefaults(applicant)}
      sourceOptions={sourceOptions}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
