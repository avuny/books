import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateFeedbackRequestMutation } from "../performance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import type { FeedbackRequestDto } from "../types.js"
import { FeedbackRequestForm } from "./feedback-request-form.js"
import {
  getCreateFeedbackRequestDefaults,
  toCreateFeedbackRequestInput,
  type FeedbackRequestFormValues,
} from "./feedback-request-form-schema.js"
import { useFeedbackRequestFormCopy } from "./use-feedback-request-form-copy.js"

export type CreateFeedbackRequestProps = {
  orgId: string
  reviewId: string
  onSuccess?: (request: FeedbackRequestDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateFeedbackRequest({
  orgId,
  reviewId,
  onSuccess,
}: CreateFeedbackRequestProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateFeedbackRequestMutation(orgId)
  const copy = useFeedbackRequestFormCopy("create")
  const respondentSource = useEmployeeOptionsSource(orgId)
  const respondentCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: FeedbackRequestFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        reviewId,
        data: toCreateFeedbackRequestInput(values),
      })
      onSuccess?.(res.data as FeedbackRequestDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <FeedbackRequestForm
      copy={copy}
      defaultValues={getCreateFeedbackRequestDefaults()}
      respondentSource={respondentSource}
      respondentCombobox={respondentCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
