import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizePosition,
  useCreatePositionMutation,
  useDepartmentOptionsSource,
  useGradeOptionsSource,
} from "../org-structure-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { PositionDto } from "../types.js"
import { PositionForm } from "./position-form.js"
import {
  getCreatePositionDefaults,
  toCreatePositionInput,
  type PositionFormValues,
} from "./org-structure-form-schema.js"
import { usePositionFormCopy } from "./use-org-structure-form-copy.js"

export type CreatePositionProps = {
  orgId: string
  onSuccess?: (position: PositionDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreatePosition({ orgId, onSuccess }: CreatePositionProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreatePositionMutation(orgId)
  const copy = usePositionFormCopy("create")

  const departmentSource = useDepartmentOptionsSource(orgId)
  const gradeSource = useGradeOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  const handleSubmit = async (values: PositionFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreatePositionInput(values),
      })
      onSuccess?.(normalizePosition(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <PositionForm
      copy={copy}
      defaultValues={getCreatePositionDefaults()}
      departmentSource={departmentSource}
      departmentCombobox={comboboxCopy}
      gradeSource={gradeSource}
      gradeCombobox={comboboxCopy}

      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
