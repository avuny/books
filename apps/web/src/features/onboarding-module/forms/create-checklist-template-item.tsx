import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateChecklistTemplateItemMutation } from "../onboarding-api.js"
import type { ChecklistTemplateItemDto } from "../types.js"
import { ChecklistTemplateItemForm } from "./checklist-template-item-form.js"
import {
  getCreateChecklistTemplateItemDefaults,
  toCreateChecklistTemplateItemInput,
  type ChecklistTemplateItemFormValues,
} from "./checklist-template-item-form-schema.js"
import { useChecklistTemplateItemFormCopy } from "./use-checklist-template-item-form-copy.js"

export type CreateChecklistTemplateItemProps = {
  orgId: string
  templateId: string
  onSuccess?: (item: ChecklistTemplateItemDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateChecklistTemplateItem({
  orgId,
  templateId,
  onSuccess,
}: CreateChecklistTemplateItemProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateChecklistTemplateItemMutation(orgId)
  const copy = useChecklistTemplateItemFormCopy("create")

  const handleSubmit = async (values: ChecklistTemplateItemFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        templateId,
        data: toCreateChecklistTemplateItemInput(values),
      })
      onSuccess?.(res.data as ChecklistTemplateItemDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ChecklistTemplateItemForm
      copy={copy}
      defaultValues={getCreateChecklistTemplateItemDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
