import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeAttendanceRecord,
  useClockOutMutation,
} from "../attendance-api.js"
import { nowTimeOfDay, workDateTimeToIso } from "../lib/attendance-dates.js"
import type { AttendanceRecordDto } from "../types.js"
import {
  toClockOutInput,
  type ClockOutFormValues,
} from "./attendance-form-schema.js"
import { ClockOutForm } from "./clock-out-form.js"
import { useClockOutFormCopy } from "./use-attendance-form-copy.js"

export type ClockOutProps = {
  orgId: string
  recordId: string
  /** The open record's work date, used to build the clock-out instant. */
  workDate: string
  onSuccess?: (record: AttendanceRecordDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function ClockOut({
  orgId,
  recordId,
  workDate,
  onSuccess,
}: ClockOutProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const clockOutMutation = useClockOutMutation(orgId)
  const copy = useClockOutFormCopy()

  const handleSubmit = async (values: ClockOutFormValues) => {
    setServerError(null)
    try {
      const response = await clockOutMutation.mutateAsync({
        orgId,
        recordId,
        data: toClockOutInput(values, workDate, workDateTimeToIso),
      })
      onSuccess?.(normalizeAttendanceRecord(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ClockOutForm
      copy={copy}
      defaultValues={{ checkOutAt: nowTimeOfDay() }}
      onSubmit={handleSubmit}
      isPending={clockOutMutation.isPending}
      errorMessage={serverError}
    />
  )
}
