import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useFeedbackRequest,
  useUpdateFeedbackRequestMutation,
} from "../performance-api.js"
import type { FeedbackRequestDto } from "../types.js"
import { RespondFeedbackRequestForm } from "./feedback-request-form.js"
import {
  getRespondFeedbackRequestDefaults,
  toRespondFeedbackRequestInput,
  type RespondFeedbackRequestFormValues,
} from "./feedback-request-form-schema.js"
import { useFeedbackRequestFormCopy } from "./use-feedback-request-form-copy.js"

export type RespondFeedbackRequestProps = {
  orgId: string
  reviewId: string
  requestId: string
  onSuccess?: (request: FeedbackRequestDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// The respond PATCH always carries status SUBMITTED (D-PERF-17); the
// server refuses non-respondents (D-PERF-6).
export function RespondFeedbackRequest({
  orgId,
  reviewId,
  requestId,
  onSuccess,
}: RespondFeedbackRequestProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { request, isLoading, isError } = useFeedbackRequest(
    orgId,
    reviewId,
    requestId,
  )
  const updateMutation = useUpdateFeedbackRequestMutation(orgId)
  const copy = useFeedbackRequestFormCopy("respond")

  if (isLoading) return null
  if (isError || !request) return null

  const handleSubmit = async (values: RespondFeedbackRequestFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        reviewId,
        requestId,
        data: toRespondFeedbackRequestInput(values),
      })
      onSuccess?.(res.data as FeedbackRequestDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <RespondFeedbackRequestForm
      copy={copy}
      defaultValues={getRespondFeedbackRequestDefaults(request)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
