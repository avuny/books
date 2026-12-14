import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCreateGoalMutation,
  useReviewCycleOptions,
} from "../performance-api.js"
import type { GoalDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import { GoalForm } from "./goal-form.js"
import {
  getCreateGoalDefaults,
  toCreateGoalInput,
  type GoalFormValues,
} from "./goal-form-schema.js"
import { useGoalFormCopy } from "./use-goal-form-copy.js"

export type CreateGoalProps = {
  orgId: string
  onSuccess?: (goal: GoalDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateGoal({ orgId, onSuccess }: CreateGoalProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateGoalMutation(orgId)
  const copy = useGoalFormCopy("create")
  const cycleSource = useReviewCycleOptions(orgId)
  const cycleCombobox = useAsyncComboboxCopy()
  const employeeSource = useEmployeeOptionsSource(orgId)
  const employeeCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: GoalFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: toCreateGoalInput(values),
      })
      onSuccess?.(res.data as GoalDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <GoalForm
      copy={copy}
      defaultValues={getCreateGoalDefaults()}
      cycleSource={cycleSource}
      cycleCombobox={cycleCombobox}
      employeeSource={employeeSource}
      employeeCombobox={employeeCombobox}
      onSubmit={handleSubmit}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
