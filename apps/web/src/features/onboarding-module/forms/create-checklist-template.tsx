import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateChecklistTemplateMutation } from "../onboarding-api.js"
import type { ChecklistTemplateDto } from "../types.js"
import { ChecklistTemplateForm } from "./checklist-template-form.js"
import {
  getCreateChecklistTemplateDefaults,
  toCreateChecklistTemplateInput,
  type ChecklistTemplateFormValues,
} from "./checklist-template-form-schema.js"
import { useChecklistTemplateFormCopy } from "./use-checklist-template-form-copy.js"

export type CreateChecklistTemplateProps = {
  orgId: string
  onSuccess?: (template: ChecklistTemplateDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateChecklistTemplate({
  orgId,
  onSuccess,
}: CreateChecklistTemplateProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateChecklistTemplateMutation(orgId)
  const copy = useChecklistTemplateFormCopy("create")

  const handleSubmit = async (values: ChecklistTemplateFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateChecklistTemplateInput(values),
      })
      onSuccess?.(res.data as ChecklistTemplateDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ChecklistTemplateForm
      copy={copy}
      defaultValues={getCreateChecklistTemplateDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
