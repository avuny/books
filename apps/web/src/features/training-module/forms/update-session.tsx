import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useTrainingEmployeeOptions,
  useTrainingSession,
  useUpdateTrainingSessionMutation,
} from "../training-api.js"
import type { TrainingSessionDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { UpdateSessionForm } from "./session-form.js"
import {
  getUpdateSessionDefaults,
  toUpdateSessionInput,
  type UpdateSessionFormValues,
} from "./session-form-schema.js"
import { useSessionFormCopy } from "./use-session-form-copy.js"

export type UpdateSessionProps = {
  orgId: string
  sessionId: string
  onSuccess?: (session: TrainingSessionDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Capacity cannot shrink below seat-consuming enrollments; that
// refusal renders inside the dialog through the form-level alert.
export function UpdateSession({
  orgId,
  sessionId,
  onSuccess,
}: UpdateSessionProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { session, isLoading, isError } = useTrainingSession(orgId, sessionId)
  const updateMutation = useUpdateTrainingSessionMutation(orgId)
  const copy = useSessionFormCopy("update", session?.status ?? "DRAFT")
  const trainerSource = useTrainingEmployeeOptions(orgId)
  const combobox = useAsyncComboboxCopy()

  if (isLoading) return null
  if (isError || !session) return null

  const handleSubmit = async (values: UpdateSessionFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        sessionId,
        data: toUpdateSessionInput(values),
      })
      onSuccess?.(res.data as TrainingSessionDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateSessionForm
      copy={copy}
      defaultValues={getUpdateSessionDefaults(session)}
      trainerSource={trainerSource}
      trainerCombobox={combobox}
      trainerInitialOption={
        session.trainerEmployeeId
          ? {
              id: session.trainerEmployeeId,
              name: session.trainerName ?? session.trainerEmployeeId,
            }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
