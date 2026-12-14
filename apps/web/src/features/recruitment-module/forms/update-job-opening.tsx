import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useJobOpening,
  usePositionNames,
  usePositionOptions,
  useUpdateJobOpeningMutation,
} from "../recruitment-api.js"
import type { JobOpeningDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { JobOpeningForm } from "./job-opening-form.js"
import {
  getUpdateJobOpeningDefaults,
  toUpdateJobOpeningInput,
  type JobOpeningFormValues,
} from "./job-opening-form-schema.js"
import { useJobOpeningFormCopy } from "./use-job-opening-form-copy.js"

export type UpdateJobOpeningProps = {
  orgId: string
  jobOpeningId: string
  onSuccess?: (opening: JobOpeningDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateJobOpening({
  orgId,
  jobOpeningId,
  onSuccess,
}: UpdateJobOpeningProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { opening, isLoading, isError } = useJobOpening(orgId, jobOpeningId)
  const updateMutation = useUpdateJobOpeningMutation(orgId)
  const copy = useJobOpeningFormCopy("update")
  const positionSource = usePositionOptions(orgId)
  const positionCombobox = useAsyncComboboxCopy()
  const { getPositionName } = usePositionNames(orgId)

  if (isLoading) return null
  if (isError || !opening) return null

  const handleSubmit = async (values: JobOpeningFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        openingId: jobOpeningId,
        data: toUpdateJobOpeningInput(values),
      })
      onSuccess?.(res.data as JobOpeningDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <JobOpeningForm
      copy={copy}
      defaultValues={getUpdateJobOpeningDefaults(opening)}
      positionSource={positionSource}
      positionCombobox={positionCombobox}
      positionInitialOption={{
        id: opening.positionId,
        name: getPositionName(opening.positionId) ?? opening.positionId,
      }}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
