import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCreateJobOpeningMutation,
  usePositionOptions,
} from "../recruitment-api.js"
import type { JobOpeningDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { JobOpeningForm } from "./job-opening-form.js"
import {
  getCreateJobOpeningDefaults,
  toCreateJobOpeningInput,
  type JobOpeningFormValues,
} from "./job-opening-form-schema.js"
import { useJobOpeningFormCopy } from "./use-job-opening-form-copy.js"

export type CreateJobOpeningProps = {
  orgId: string
  onSuccess?: (opening: JobOpeningDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateJobOpening({ orgId, onSuccess }: CreateJobOpeningProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateJobOpeningMutation(orgId)
  const copy = useJobOpeningFormCopy("create")
  const positionSource = usePositionOptions(orgId)
  const positionCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: JobOpeningFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateJobOpeningInput(values),
      })
      onSuccess?.(res.data as JobOpeningDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <JobOpeningForm
      copy={copy}
      defaultValues={getCreateJobOpeningDefaults()}
      positionSource={positionSource}
      positionCombobox={positionCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
