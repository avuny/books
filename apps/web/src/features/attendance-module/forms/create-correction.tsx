import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeAttendanceCorrection,
  useCreateAttendanceCorrectionMutation,
} from "../attendance-api.js"
import type { AttendanceCorrectionDto } from "../types.js"
import {
  getCreateCorrectionDefaults,
  toCreateCorrectionInput,
  type CorrectionFormValues,
} from "./attendance-form-schema.js"
import { CorrectionForm } from "./correction-form.js"
import { useCorrectionFormCopy } from "./use-attendance-form-copy.js"

export type CreateCorrectionProps = {
  orgId: string
  recordId: string
  onSuccess?: (correction: AttendanceCorrectionDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateCorrection({
  orgId,
  recordId,
  onSuccess,
}: CreateCorrectionProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateAttendanceCorrectionMutation(orgId)
  const copy = useCorrectionFormCopy()

  const handleSubmit = async (values: CorrectionFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateCorrectionInput(recordId, values),
      })
      onSuccess?.(normalizeAttendanceCorrection(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <CorrectionForm
      copy={copy}
      defaultValues={getCreateCorrectionDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
