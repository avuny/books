import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateReviewCycleMutation } from "../performance-api.js"
import type { ReviewCycleDto } from "../types.js"
import { ReviewCycleForm } from "./review-cycle-form.js"
import {
  getCreateReviewCycleDefaults,
  toCreateReviewCycleInput,
  type ReviewCycleFormValues,
} from "./review-cycle-form-schema.js"
import { useReviewCycleFormCopy } from "./use-review-cycle-form-copy.js"

export type CreateReviewCycleProps = {
  orgId: string
  onSuccess?: (cycle: ReviewCycleDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateReviewCycle({
  orgId,
  onSuccess,
}: CreateReviewCycleProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateReviewCycleMutation(orgId)
  const copy = useReviewCycleFormCopy("create")

  const handleSubmit = async (values: ReviewCycleFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateReviewCycleInput(values),
      })
      onSuccess?.(res.data as ReviewCycleDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ReviewCycleForm
      copy={copy}
      defaultValues={getCreateReviewCycleDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
