import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeAttendanceRecord,
  useAttendanceEmployeeOptionsSource,
  useClockInMutation,
} from "../attendance-api.js"
import {
  nowTimeOfDay,
  todayIsoDate,
  workDateTimeToIso,
} from "../lib/attendance-dates.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { AttendanceRecordDto } from "../types.js"
import {
  toClockInInput,
  type ClockInFormValues,
} from "./attendance-form-schema.js"
import { ClockInForm } from "./clock-in-form.js"
import { useClockInFormCopy } from "./use-attendance-form-copy.js"

export type ClockInProps = {
  orgId: string
  onSuccess?: (record: AttendanceRecordDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// The work date defaults to today (local date) and the time to now;
// both stay editable because the server, not the browser, decides
// the work date in the organization time zone (R1).
export function ClockIn({ orgId, onSuccess }: ClockInProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const clockInMutation = useClockInMutation(orgId)
  const copy = useClockInFormCopy()

  const employeeSource = useAttendanceEmployeeOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  const handleSubmit = async (values: ClockInFormValues) => {
    setServerError(null)
    try {
      const response = await clockInMutation.mutateAsync({
        orgId,
        data: toClockInInput(values, workDateTimeToIso),
      })
      onSuccess?.(normalizeAttendanceRecord(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <ClockInForm
      copy={copy}
      defaultValues={{
        employeeId: "",
        workDate: todayIsoDate(),
        checkInAt: nowTimeOfDay(),
      }}
      employeeSource={employeeSource}
      employeeCombobox={comboboxCopy}
      onSubmit={handleSubmit}
      isPending={clockInMutation.isPending}
      errorMessage={serverError}
    />
  )
}
