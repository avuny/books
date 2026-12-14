import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeLeaveType,
  useCreateLeaveTypeMutation,
} from "../leave-api.js"
import type { LeaveTypeDto } from "../types.js"
import { LeaveTypeForm } from "./leave-type-form.js"
import {
  getCreateLeaveTypeDefaults,
  toCreateLeaveTypeInput,
  type LeaveTypeFormValues,
} from "./leave-type-form-schema.js"
import { useLeaveTypeFormCopy } from "./use-leave-type-form-copy.js"

export type CreateLeaveTypeProps = {
  orgId: string
  onSuccess?: (leaveType: LeaveTypeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateLeaveType({ orgId, onSuccess }: CreateLeaveTypeProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateLeaveTypeMutation(orgId)
  const copy = useLeaveTypeFormCopy("create")

  const handleSubmit = async (values: LeaveTypeFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateLeaveTypeInput(values),
      })
      onSuccess?.(normalizeLeaveType(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <LeaveTypeForm
      copy={copy}
      defaultValues={getCreateLeaveTypeDefaults()}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
