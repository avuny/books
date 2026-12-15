
import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCourseOptions,
  useCreateTrainingSessionMutation,
  useTrainingEmployeeOptions,
} from "../training-api.js"
import type { TrainingSessionDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { SessionForm } from "./session-form.js"
import {
  getCreateSessionDefaults,
  toCreateSessionInput,
  type SessionFormValues,
} from "./session-form-schema.js"
import { useSessionFormCopy } from "./use-session-form-copy.js"

export type CreateSessionProps = {
  orgId: string
  initialCourseId?: string
  onSuccess?: (session: TrainingSessionDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateSession({
  orgId,
  initialCourseId,
  onSuccess,
}: CreateSessionProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateTrainingSessionMutation(orgId)
  const copy = useSessionFormCopy("create")
  const courseSource = useCourseOptions(orgId, { activeOnly: true })
  const trainerSource = useTrainingEmployeeOptions(orgId)
  const combobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: SessionFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateSessionInput(values),
      })
      onSuccess?.(res.data as TrainingSessionDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <SessionForm
      copy={copy}
      defaultValues={getCreateSessionDefaults(initialCourseId)}
      courseSource={courseSource}
      courseCombobox={combobox}
      trainerSource={trainerSource}
      trainerCombobox={combobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
