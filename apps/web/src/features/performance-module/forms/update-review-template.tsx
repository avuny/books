import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useReviewTemplate,
  useUpdateReviewTemplateMutation,
} from "../performance-api.js"
import type { ReviewTemplateDto } from "../types.js"
import { ReviewTemplateForm } from "./review-template-form.js"
import {
  getUpdateReviewTemplateDefaults,
  toUpdateReviewTemplateInput,
  type ReviewTemplateFormValues,
} from "./review-template-form-schema.js"
import { useReviewTemplateFormCopy } from "./use-review-template-form-copy.js"

export type UpdateReviewTemplateProps = {
  orgId: string
  cycleId: string
  templateId: string
  onSuccess?: (template: ReviewTemplateDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Running reviews keep their snapshot, so edits here never rewrite them.
export function UpdateReviewTemplate({
  orgId,
  cycleId,
  templateId,
  onSuccess,
}: UpdateReviewTemplateProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { template, isLoading, isError } = useReviewTemplate(
    orgId,
    cycleId,
    templateId,
  )
  const updateMutation = useUpdateReviewTemplateMutation(orgId)
  const copy = useReviewTemplateFormCopy("update")

  if (isLoading) return null
  if (isError || !template) return null

  const handleSubmit = async (values: ReviewTemplateFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        cycleId,
        templateId,
        data: toUpdateReviewTemplateInput(values),
      })
      onSuccess?.(res.data as ReviewTemplateDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ReviewTemplateForm
      copy={copy}
      defaultValues={getUpdateReviewTemplateDefaults(template)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
