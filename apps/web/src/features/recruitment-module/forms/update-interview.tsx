import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useInterview,
  useUpdateInterviewMutation,
} from "../recruitment-api.js"
import type { InterviewDto } from "../types.js"
import { InterviewForm } from "./interview-form.js"
import {
  getUpdateInterviewDefaults,
  toUpdateInterviewInput,
  type InterviewFormValues,
} from "./interview-form-schema.js"
import { useInterviewFormCopy } from "./use-interview-form-copy.js"

export type UpdateInterviewProps = {
  orgId: string
  interviewId: string
  onSuccess?: (interview: InterviewDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateInterview({
  orgId,
  interviewId,
  onSuccess,
}: UpdateInterviewProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { interview, isLoading, isError } = useInterview(orgId, interviewId)
  const updateMutation = useUpdateInterviewMutation(orgId)
  const copy = useInterviewFormCopy("update")

  if (isLoading) return null
  if (isError || !interview) return null

  const handleSubmit = async (values: InterviewFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        interviewId,
        data: toUpdateInterviewInput(values),
      })
      onSuccess?.(res.data as InterviewDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <InterviewForm
      copy={copy}
      defaultValues={getUpdateInterviewDefaults(interview)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
