import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeShiftAssignment,
  useAttendanceEmployeeNames,
  useAttendanceEmployeeOptionsSource,
  useShiftAssignment,
  useShiftNames,
  useShiftOptionsSource,
  useUpdateShiftAssignmentMutation,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { ShiftAssignmentDto } from "../types.js"
import {
  getUpdateShiftAssignmentDefaults,
  toUpdateShiftAssignmentInput,
  type ShiftAssignmentFormValues,
} from "./attendance-form-schema.js"
import { ShiftAssignmentForm } from "./shift-assignment-form.js"
import { useShiftAssignmentFormCopy } from "./use-attendance-form-copy.js"

export type UpdateShiftAssignmentProps = {
  orgId: string
  assignmentId: string
  onSuccess?: (assignment: ShiftAssignmentDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateShiftAssignment({
  orgId,
  assignmentId,
  onSuccess,
}: UpdateShiftAssignmentProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { assignment, isLoading, error } = useShiftAssignment(
    orgId,
    assignmentId,
  )
  const updateMutation = useUpdateShiftAssignmentMutation(orgId)
  const copy = useShiftAssignmentFormCopy("update")

  const employeeSource = useAttendanceEmployeeOptionsSource(orgId)
  const shiftSource = useShiftOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { getEmployeeName } = useAttendanceEmployeeNames(orgId)
  const { getShiftName } = useShiftNames(orgId)
  const employeeName = assignment?.employeeId
    ? getEmployeeName(assignment.employeeId)
    : null
  const shiftName = assignment?.shiftId
    ? getShiftName(assignment.shiftId)
    : null

  const handleSubmit = async (values: ShiftAssignmentFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        assignmentId,
        data: toUpdateShiftAssignmentInput(values),
      })
      onSuccess?.(normalizeShiftAssignment(response.data))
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

  if (!assignment) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <ShiftAssignmentForm
      copy={copy}
      defaultValues={getUpdateShiftAssignmentDefaults(assignment)}
      employeeSource={employeeSource}
      employeeCombobox={comboboxCopy}
      employeeInitialOption={
        assignment.employeeId && employeeName
          ? { id: assignment.employeeId, name: employeeName }
          : null
      }
      employeeDisabled
      shiftSource={shiftSource}
      shiftCombobox={comboboxCopy}
      shiftInitialOption={
        assignment.shiftId && shiftName
          ? { id: assignment.shiftId, name: shiftName }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
