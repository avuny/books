import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeHoliday,
  useCreateHolidayMutation,
  useHolidayCalendarOptionsSource,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { HolidayDto } from "../types.js"
import {
  getCreateHolidayDefaults,
  toCreateHolidayInput,
  type HolidayFormValues,
} from "./attendance-form-schema.js"
import { HolidayForm } from "./holiday-form.js"
import { useHolidayFormCopy } from "./use-attendance-form-copy.js"

export type CreateHolidayProps = {
  orgId: string
  onSuccess?: (holiday: HolidayDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateHoliday({ orgId, onSuccess }: CreateHolidayProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateHolidayMutation(orgId)
  const copy = useHolidayFormCopy("create")

  const calendarSource = useHolidayCalendarOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  const handleSubmit = async (values: HolidayFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateHolidayInput(values),
      })
      onSuccess?.(normalizeHoliday(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <HolidayForm
      copy={copy}
      defaultValues={getCreateHolidayDefaults()}
      calendarSource={calendarSource}
      calendarCombobox={comboboxCopy}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
