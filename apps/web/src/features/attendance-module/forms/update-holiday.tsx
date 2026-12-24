import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeHoliday,
  useHoliday,
  useHolidayCalendarNames,
  useHolidayCalendarOptionsSource,
  useUpdateHolidayMutation,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { HolidayDto } from "../types.js"
import {
  getUpdateHolidayDefaults,
  toUpdateHolidayInput,
  type HolidayFormValues,
} from "./attendance-form-schema.js"
import { HolidayForm } from "./holiday-form.js"
import { useHolidayFormCopy } from "./use-attendance-form-copy.js"

export type UpdateHolidayProps = {
  orgId: string
  holidayId: string
  onSuccess?: (holiday: HolidayDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateHoliday({
  orgId,
  holidayId,
  onSuccess,
}: UpdateHolidayProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { holiday, isLoading, error } = useHoliday(orgId, holidayId)
  const updateMutation = useUpdateHolidayMutation(orgId)
  const copy = useHolidayFormCopy("update")

  const calendarSource = useHolidayCalendarOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const { getHolidayCalendarName } = useHolidayCalendarNames(orgId)
  const calendarName = holiday?.calendarId
    ? getHolidayCalendarName(holiday.calendarId)
    : null

  const handleSubmit = async (values: HolidayFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        holidayId,
        data: toUpdateHolidayInput(values),
      })
      onSuccess?.(normalizeHoliday(response.data))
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

  if (!holiday) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <HolidayForm
      copy={copy}
      defaultValues={getUpdateHolidayDefaults(holiday)}
      calendarSource={calendarSource}
      calendarCombobox={comboboxCopy}
      calendarInitialOption={
        holiday.calendarId && calendarName
          ? { id: holiday.calendarId, name: calendarName }
          : null
      }
      calendarDisabled
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
