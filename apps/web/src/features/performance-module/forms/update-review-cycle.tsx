import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useReviewCycle,
  useReviewTemplateNames,
  useReviewTemplateOptions,
  useUpdateReviewCycleMutation,
} from "../performance-api.js"
import type { ReviewCycleDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { UpdateReviewCycleForm } from "./review-cycle-form.js"
import {
  getUpdateReviewCycleDefaults,
  toUpdateReviewCycleInput,
  type UpdateReviewCycleFormValues,
} from "./review-cycle-form-schema.js"
import { useReviewCycleFormCopy } from "./use-review-cycle-form-copy.js"

export type UpdateReviewCycleProps = {
  orgId: string
  cycleId: string
  onSuccess?: (cycle: ReviewCycleDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateReviewCycle({
  orgId,
  cycleId,
  onSuccess,
}: UpdateReviewCycleProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { cycle, isLoading, isError } = useReviewCycle(orgId, cycleId)
  const updateMutation = useUpdateReviewCycleMutation(orgId)
  const copy = useReviewCycleFormCopy("update", cycle?.status ?? "DRAFT")
  const templateSource = useReviewTemplateOptions(orgId, cycleId)
  const templateCombobox = useAsyncComboboxCopy()
  const { getReviewTemplateName } = useReviewTemplateNames(orgId, cycleId)

  if (isLoading) return null
  if (isError || !cycle) return null

  const handleSubmit = async (values: UpdateReviewCycleFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        cycleId,
        data: toUpdateReviewCycleInput(values, cycle.status),
      })
      onSuccess?.(res.data as ReviewCycleDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateReviewCycleForm
      copy={copy}
      defaultValues={getUpdateReviewCycleDefaults(cycle)}
      templateSource={templateSource}
      templateCombobox={templateCombobox}
      templateInitialOption={
        cycle.templateId
          ? {
              id: cycle.templateId,
              name: getReviewTemplateName(cycle.templateId) ?? cycle.templateId,
            }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
