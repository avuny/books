import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeGrade,
  useCreateGradeMutation,
  useGradeAbilities,
} from "../org-structure-api.js"
import type { GradeDto } from "../types.js"
import { GradeForm } from "./grade-form.js"
import {
  getCreateGradeDefaults,
  toCreateGradeInput,
  type GradeFormValues,
} from "./org-structure-form-schema.js"
import { useGradeFormCopy } from "./use-org-structure-form-copy.js"

export type CreateGradeProps = {
  orgId: string
  onSuccess?: (grade: GradeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateGrade({ orgId, onSuccess }: CreateGradeProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateGradeMutation(orgId)
  const copy = useGradeFormCopy("create")

  const abilities = useGradeAbilities(orgId)

  const handleSubmit = async (values: GradeFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateGradeInput(values),
      })
      onSuccess?.(normalizeGrade(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <GradeForm
      copy={copy}
      defaultValues={getCreateGradeDefaults()}
      sensitiveLocked={!abilities.canReadSensitive}

      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
