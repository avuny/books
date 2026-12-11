import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateReviewTemplateMutation } from "../performance-api.js"
import type { ReviewTemplateDto } from "../types.js"
import { ReviewTemplateForm } from "./review-template-form.js"
import {
  getCreateReviewTemplateDefaults,
  toCreateReviewTemplateInput,
  type ReviewTemplateFormValues,
} from "./review-template-form-schema.js"
import { useReviewTemplateFormCopy } from "./use-review-template-form-copy.js"

export type CreateReviewTemplateProps = {
  orgId: string
  cycleId: string
  onSuccess?: (template: ReviewTemplateDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Templates are nested under their cycle (D-PERF-1): no registry.
export function CreateReviewTemplate({
  orgId,
  cycleId,
  onSuccess,
}: CreateReviewTemplateProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateReviewTemplateMutation(orgId)
  const copy = useReviewTemplateFormCopy("create")

  const handleSubmit = async (values: ReviewTemplateFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        cycleId,
        data: toCreateReviewTemplateInput(values),
      })
      onSuccess?.(res.data as ReviewTemplateDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ReviewTemplateForm
      copy={copy}
      defaultValues={getCreateReviewTemplateDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
