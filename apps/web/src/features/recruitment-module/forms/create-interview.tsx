import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateInterviewMutation } from "../recruitment-api.js"
import type { InterviewDto } from "../types.js"
import { InterviewForm } from "./interview-form.js"
import {
  getCreateInterviewDefaults,
  toCreateInterviewInput,
  type InterviewFormValues,
} from "./interview-form-schema.js"
import { useInterviewFormCopy } from "./use-interview-form-copy.js"

export type CreateInterviewProps = {
  orgId: string
  applicationId: string
  onSuccess?: (interview: InterviewDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateInterview({
  orgId,
  applicationId,
  onSuccess,
}: CreateInterviewProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateInterviewMutation(orgId)
  const copy = useInterviewFormCopy("create")

  const handleSubmit = async (values: InterviewFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        applicationId,
        data: toCreateInterviewInput(values),
      })
      onSuccess?.(res.data as InterviewDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <InterviewForm
      copy={copy}
      defaultValues={getCreateInterviewDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
