import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useChecklistTemplate,
  useUpdateChecklistTemplateMutation,
} from "../onboarding-api.js"
import type { ChecklistTemplateDto } from "../types.js"
import { ChecklistTemplateForm } from "./checklist-template-form.js"
import {
  getUpdateChecklistTemplateDefaults,
  toUpdateChecklistTemplateInput,
  type ChecklistTemplateFormValues,
} from "./checklist-template-form-schema.js"
import { useChecklistTemplateFormCopy } from "./use-checklist-template-form-copy.js"

export type UpdateChecklistTemplateProps = {
  orgId: string
  templateId: string
  onSuccess?: (template: ChecklistTemplateDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateChecklistTemplate({
  orgId,
  templateId,
  onSuccess,
}: UpdateChecklistTemplateProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { template, isLoading, isError } = useChecklistTemplate(
    orgId,
    templateId,
  )
  const updateMutation = useUpdateChecklistTemplateMutation(orgId)
  const copy = useChecklistTemplateFormCopy("update")

  if (isLoading) return null
  if (isError || !template) return null

  const handleSubmit = async (values: ChecklistTemplateFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        templateId,
        data: toUpdateChecklistTemplateInput(values),
      })
      onSuccess?.(res.data as ChecklistTemplateDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ChecklistTemplateForm
      copy={copy}
      defaultValues={getUpdateChecklistTemplateDefaults(template)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
