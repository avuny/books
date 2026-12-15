import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCreateReviewMutation,
  useReviewCycleOptions,
} from "../performance-api.js"
import type { ReviewDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import { ReviewForm } from "./review-form.js"
import {
  getCreateReviewDefaults,
  toCreateReviewInput,
  type ReviewFormValues,
} from "./review-form-schema.js"
import { useReviewFormCopy } from "./use-review-form-copy.js"

export type CreateReviewProps = {
  orgId: string
  onSuccess?: (review: ReviewDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateReview({ orgId, onSuccess }: CreateReviewProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateReviewMutation(orgId)
  const copy = useReviewFormCopy("create")
  const cycleSource = useReviewCycleOptions(orgId)
  const cycleCombobox = useAsyncComboboxCopy()
  const employeeSource = useEmployeeOptionsSource(orgId)
  const employeeCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: ReviewFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateReviewInput(values),
      })
      onSuccess?.(res.data as ReviewDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ReviewForm
      copy={copy}
      defaultValues={getCreateReviewDefaults()}
      cycleSource={cycleSource}
      cycleCombobox={cycleCombobox}
      employeeSource={employeeSource}
      employeeCombobox={employeeCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
