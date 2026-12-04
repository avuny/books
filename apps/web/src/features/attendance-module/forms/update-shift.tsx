import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeShift,
  useShift,
  useUpdateShiftMutation,
} from "../attendance-api.js"
import type { ShiftDto } from "../types.js"
import {
  getUpdateShiftDefaults,
  toUpdateShiftInput,
  type ShiftFormValues,
} from "./attendance-form-schema.js"
import { ShiftForm } from "./shift-form.js"
import { useShiftFormCopy } from "./use-attendance-form-copy.js"

export type UpdateShiftProps = {
  orgId: string
  shiftId: string
  onSuccess?: (shift: ShiftDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateShift({ orgId, shiftId, onSuccess }: UpdateShiftProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { shift, isLoading, error } = useShift(orgId, shiftId)
  const updateMutation = useUpdateShiftMutation(orgId)
  const copy = useShiftFormCopy("update")

  const handleSubmit = async (values: ShiftFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        shiftId,
        data: toUpdateShiftInput(values),
      })
      onSuccess?.(normalizeShift(response.data))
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

  if (!shift) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <ShiftForm
      copy={copy}
      defaultValues={getUpdateShiftDefaults(shift)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
