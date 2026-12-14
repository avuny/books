import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeHolidayCalendar,
  useBranchNames,
  useBranchOptionsSource,
  useHolidayCalendar,
  useUpdateHolidayCalendarMutation,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { HolidayCalendarDto } from "../types.js"
import {
  getUpdateHolidayCalendarDefaults,
  toUpdateHolidayCalendarInput,
  type HolidayCalendarFormValues,
} from "./attendance-form-schema.js"
import { HolidayCalendarForm } from "./holiday-calendar-form.js"
import { useHolidayCalendarFormCopy } from "./use-attendance-form-copy.js"

export type UpdateHolidayCalendarProps = {
  orgId: string
  calendarId: string
  onSuccess?: (calendar: HolidayCalendarDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateHolidayCalendar({
  orgId,
  calendarId,
  onSuccess,
}: UpdateHolidayCalendarProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { calendar, isLoading, error } = useHolidayCalendar(orgId, calendarId)
  const updateMutation = useUpdateHolidayCalendarMutation(orgId)
  const copy = useHolidayCalendarFormCopy("update")

  const branchSource = useBranchOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { getBranchName } = useBranchNames(orgId)
  const branchName = calendar?.branchId
    ? getBranchName(calendar.branchId)
    : null

  const handleSubmit = async (values: HolidayCalendarFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        calendarId,
        data: toUpdateHolidayCalendarInput(values),
      })
      onSuccess?.(normalizeHolidayCalendar(response.data))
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

  if (!calendar) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <HolidayCalendarForm
      copy={copy}
      defaultValues={getUpdateHolidayCalendarDefaults(calendar)}
      branchSource={branchSource}
      branchCombobox={comboboxCopy}
      branchInitialOption={
        calendar.branchId && branchName
          ? { id: calendar.branchId, name: branchName }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
