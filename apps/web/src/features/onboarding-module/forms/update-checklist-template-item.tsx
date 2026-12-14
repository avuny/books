import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useChecklistTemplateItem,
  useUpdateChecklistTemplateItemMutation,
} from "../onboarding-api.js"
import type { ChecklistTemplateItemDto } from "../types.js"
import { ChecklistTemplateItemForm } from "./checklist-template-item-form.js"
import {
  getUpdateChecklistTemplateItemDefaults,
  toUpdateChecklistTemplateItemInput,
  type ChecklistTemplateItemFormValues,
} from "./checklist-template-item-form-schema.js"
import { useChecklistTemplateItemFormCopy } from "./use-checklist-template-item-form-copy.js"

export type UpdateChecklistTemplateItemProps = {
  orgId: string
  templateId: string
  itemId: string
  onSuccess?: (item: ChecklistTemplateItemDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateChecklistTemplateItem({
  orgId,
  templateId,
  itemId,
  onSuccess,
}: UpdateChecklistTemplateItemProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { item, isLoading, isError } = useChecklistTemplateItem(
    orgId,
    templateId,
    itemId,
  )
  const updateMutation = useUpdateChecklistTemplateItemMutation(orgId)
  const copy = useChecklistTemplateItemFormCopy("update")

  if (isLoading) return null
  if (isError || !item) return null

  const handleSubmit = async (values: ChecklistTemplateItemFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        templateId,
        itemId,
        data: toUpdateChecklistTemplateItemInput(values),
      })
      onSuccess?.(res.data as ChecklistTemplateItemDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ChecklistTemplateItemForm
      copy={copy}
      defaultValues={getUpdateChecklistTemplateItemDefaults(item)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
