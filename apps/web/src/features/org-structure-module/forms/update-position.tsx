import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizePosition,
  useDepartmentNames,
  useGradeNames,
  useDepartmentOptionsSource,
  useGradeOptionsSource,
  usePosition,
  useUpdatePositionMutation,
} from "../org-structure-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { PositionDto } from "../types.js"
import { PositionForm } from "./position-form.js"
import {
  getUpdatePositionDefaults,
  toUpdatePositionInput,
  type PositionFormValues,
} from "./org-structure-form-schema.js"
import { usePositionFormCopy } from "./use-org-structure-form-copy.js"

export type UpdatePositionProps = {
  orgId: string
  positionId: string
  onSuccess?: (position: PositionDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdatePosition({
  orgId,
  positionId,
  onSuccess,
}: UpdatePositionProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { position, isLoading, error } = usePosition(orgId, positionId)
  const updateMutation = useUpdatePositionMutation(orgId)
  const copy = usePositionFormCopy("update")

  const departmentSource = useDepartmentOptionsSource(orgId)
  const gradeSource = useGradeOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getGradeName } = useGradeNames(orgId)
  const departmentName = position?.departmentId
    ? getDepartmentName(position.departmentId)
    : null
  const gradeName = position?.gradeId ? getGradeName(position.gradeId) : null

  const handleSubmit = async (values: PositionFormValues) => {
    setServerError(null)
    try {
      const data = toUpdatePositionInput(values)

      const response = await updateMutation.mutateAsync({
        orgId,
        positionId,
        data,
      })
      onSuccess?.(normalizePosition(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <div className="grid gap-4" aria-busy>
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    )
  }

  if (!position) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <PositionForm
      copy={copy}
      defaultValues={getUpdatePositionDefaults(position)}
      departmentSource={departmentSource}
      departmentCombobox={comboboxCopy}
      departmentInitialOption={
        position.departmentId && departmentName
          ? { id: position.departmentId, name: departmentName }
          : null
      }
      gradeSource={gradeSource}
      gradeCombobox={comboboxCopy}
      gradeInitialOption={
        position.gradeId && gradeName
          ? { id: position.gradeId, name: gradeName }
          : null
      }

      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
