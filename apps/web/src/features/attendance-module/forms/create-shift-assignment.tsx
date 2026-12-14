import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeShiftAssignment,
  useAttendanceEmployeeOptionsSource,
  useCreateShiftAssignmentMutation,
  useShiftOptionsSource,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { ShiftAssignmentDto } from "../types.js"
import {
  getCreateShiftAssignmentDefaults,
  toCreateShiftAssignmentInput,
  type ShiftAssignmentFormValues,
} from "./attendance-form-schema.js"
import { ShiftAssignmentForm } from "./shift-assignment-form.js"
import { useShiftAssignmentFormCopy } from "./use-attendance-form-copy.js"

export type CreateShiftAssignmentProps = {
  orgId: string
  onSuccess?: (assignment: ShiftAssignmentDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateShiftAssignment({
  orgId,
  onSuccess,
}: CreateShiftAssignmentProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateShiftAssignmentMutation(orgId)
  const copy = useShiftAssignmentFormCopy("create")

  const employeeSource = useAttendanceEmployeeOptionsSource(orgId)
  const shiftSource = useShiftOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  const handleSubmit = async (values: ShiftAssignmentFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateShiftAssignmentInput(values),
      })
      onSuccess?.(normalizeShiftAssignment(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ShiftAssignmentForm
      copy={copy}
      defaultValues={getCreateShiftAssignmentDefaults()}
      employeeSource={employeeSource}
      employeeCombobox={comboboxCopy}
      shiftSource={shiftSource}
      shiftCombobox={comboboxCopy}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
