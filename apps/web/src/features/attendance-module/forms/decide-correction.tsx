import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeAttendanceCorrection,
  useDecideAttendanceCorrectionMutation,
} from "../attendance-api.js"
import type { AttendanceCorrectionDto } from "../types.js"
import {
  getDecideCorrectionDefaults,
  toDecideCorrectionInput,
  type DecideCorrectionFormValues,
} from "./attendance-form-schema.js"
import { DecideCorrectionForm } from "./decide-correction-form.js"
import { useDecideCorrectionFormCopy } from "./use-attendance-form-copy.js"

export type DecideCorrectionProps = {
  orgId: string
  correctionId: string
  onSuccess?: (correction: AttendanceCorrectionDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Approving applies the proposed values to the record, so the caller
// (list or details) refetches through the mutation's invalidation.
export function DecideCorrection({
  orgId,
  correctionId,
  onSuccess,
}: DecideCorrectionProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const decideMutation = useDecideAttendanceCorrectionMutation(orgId)
  const copy = useDecideCorrectionFormCopy()

  const handleSubmit = async (values: DecideCorrectionFormValues) => {
    setServerError(null)
    try {
      const response = await decideMutation.mutateAsync({
        orgId,
        correctionId,
        data: toDecideCorrectionInput(values),
      })
      onSuccess?.(normalizeAttendanceCorrection(response.data.correction))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <DecideCorrectionForm
      copy={copy}
      defaultValues={getDecideCorrectionDefaults()}
      onSubmit={handleSubmit}
      isPending={decideMutation.isPending}
      errorMessage={serverError}
    />
  )
}
