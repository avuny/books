import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeGrade,
  useGrade,
  useGradeAbilities,
  useUpdateGradeMutation,
} from "../org-structure-api.js"
import type { GradeDto } from "../types.js"
import { GradeForm } from "./grade-form.js"
import {
  getUpdateGradeDefaults,
  toUpdateGradeInput,
  type GradeFormValues,
} from "./org-structure-form-schema.js"
import { useGradeFormCopy } from "./use-org-structure-form-copy.js"

export type UpdateGradeProps = {
  orgId: string
  gradeId: string
  onSuccess?: (grade: GradeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateGrade({ orgId, gradeId, onSuccess }: UpdateGradeProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { grade, isLoading, error } = useGrade(orgId, gradeId)
  const updateMutation = useUpdateGradeMutation(orgId)
  const copy = useGradeFormCopy("update")

  const abilities = useGradeAbilities(orgId)

  const handleSubmit = async (values: GradeFormValues) => {
    setServerError(null)
    try {
      const data = toUpdateGradeInput(values)
      if (!abilities.canReadSensitive) {
        // Never let an edit from a caller who cannot read the salary band
        // clear it: the form locked those fields, so drop them here too.
        data.salaryBandMin = undefined
        data.salaryBandMax = undefined
      }

      const response = await updateMutation.mutateAsync({
        orgId,
        gradeId,
        data,
      })
      onSuccess?.(normalizeGrade(response.data))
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

  if (!grade) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <GradeForm
      copy={copy}
      defaultValues={getUpdateGradeDefaults(grade)}
      sensitiveLocked={!abilities.canReadSensitive}

      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
