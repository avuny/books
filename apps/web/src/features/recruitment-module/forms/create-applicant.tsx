import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateApplicantMutation } from "../recruitment-api.js"
import type { ApplicantDto } from "../types.js"
import { ApplicantForm } from "./applicant-form.js"
import {
  getCreateApplicantDefaults,
  toCreateApplicantInput,
  type ApplicantFormValues,
} from "./applicant-form-schema.js"
import {
  useApplicantFormCopy,
  useApplicantSourceOptions,
} from "./use-applicant-form-copy.js"

export type CreateApplicantProps = {
  orgId: string
  onSuccess?: (applicant: ApplicantDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateApplicant({ orgId, onSuccess }: CreateApplicantProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null)
  const createMutation = useCreateApplicantMutation(orgId)
  const copy = useApplicantFormCopy("create")
  const sourceOptions = useApplicantSourceOptions()

  const handleSubmit = async (values: ApplicantFormValues) => {
    setServerError(null)
    setDuplicateWarning(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateApplicantInput(values),
      })
      const data = res.data as {
        applicant: ApplicantDto
        duplicateWarning: { id: string; fullName: string | null }[]
      }
      if (data.duplicateWarning.length > 0) {
        setDuplicateWarning(
          data.duplicateWarning
            .map((match) => match.fullName ?? match.id)
            .join(", "),
        )
      }
      onSuccess?.(data.applicant)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ApplicantForm
      copy={copy}
      defaultValues={getCreateApplicantDefaults()}
      sourceOptions={sourceOptions}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
      duplicateWarning={duplicateWarning}
    />
  )
}
