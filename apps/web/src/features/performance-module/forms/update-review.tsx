import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useReview, useUpdateReviewMutation } from "../performance-api.js"
import type { ReviewDto } from "../types.js"
import { UpdateReviewForm } from "./review-form.js"
import {
  getUpdateReviewDefaults,
  toUpdateReviewInput,
  type UpdateReviewFormValues,
} from "./review-form-schema.js"
import { useReviewFormCopy } from "./use-review-form-copy.js"

export type UpdateReviewProps = {
  orgId: string
  reviewId: string
  onSuccess?: (review: ReviewDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateReview({
  orgId,
  reviewId,
  onSuccess,
}: UpdateReviewProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { review, isLoading, isError } = useReview(orgId, reviewId)
  const updateMutation = useUpdateReviewMutation(orgId)
  const copy = useReviewFormCopy("update", review?.status ?? "DRAFT")

  if (isLoading) return null
  if (isError || !review) return null

  const handleSubmit = async (values: UpdateReviewFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        reviewId,
        data: toUpdateReviewInput(values, review.status),
      })
      onSuccess?.(res.data as ReviewDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateReviewForm
      copy={copy}
      defaultValues={getUpdateReviewDefaults(review)}
      ratingScale={review.ratingScale}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
