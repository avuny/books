import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeHolidayCalendar,
  useBranchOptionsSource,
  useCreateHolidayCalendarMutation,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import type { HolidayCalendarDto } from "../types.js"
import {
  getCreateHolidayCalendarDefaults,
  toCreateHolidayCalendarInput,
  type HolidayCalendarFormValues,
} from "./attendance-form-schema.js"
import { HolidayCalendarForm } from "./holiday-calendar-form.js"
import { useHolidayCalendarFormCopy } from "./use-attendance-form-copy.js"

export type CreateHolidayCalendarProps = {
  orgId: string
  onSuccess?: (calendar: HolidayCalendarDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateHolidayCalendar({
  orgId,
  onSuccess,
}: CreateHolidayCalendarProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateHolidayCalendarMutation(orgId)
  const copy = useHolidayCalendarFormCopy("create")

  const branchSource = useBranchOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  const handleSubmit = async (values: HolidayCalendarFormValues) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: toCreateHolidayCalendarInput(values),
      })
      onSuccess?.(normalizeHolidayCalendar(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <HolidayCalendarForm
      copy={copy}
      defaultValues={getCreateHolidayCalendarDefaults()}
      branchSource={branchSource}
      branchCombobox={comboboxCopy}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
