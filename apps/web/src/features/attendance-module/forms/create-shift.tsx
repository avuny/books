import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { normalizeShift, useCreateShiftMutation } from "../attendance-api.js"
import type { ShiftDto } from "../types.js"
import {
  getCreateShiftDefaults,
  toCreateShiftInput,
  type ShiftFormValues,
} from "./attendance-form-schema.js"
import { ShiftForm } from "./shift-form.js"
import { useShiftFormCopy } from "./use-attendance-form-copy.js"

export type CreateShiftProps = {
  orgId: string
  onSuccess?: (shift: ShiftDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateShift({ orgId, onSuccess }: CreateShiftProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateShiftMutation(orgId)
  const copy = useShiftFormCopy("create")

  const handleSubmit = async (values: ShiftFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateShiftInput(values),
      })
      onSuccess?.(normalizeShift(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ShiftForm
      copy={copy}
      defaultValues={getCreateShiftDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
