import { useState } from "react"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCycleNames,
  useGoal,
  useReviewCycleOptions,
  useUpdateGoalMutation,
} from "../performance-api.js"
import type { GoalDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { UpdateGoalForm } from "./goal-form.js"
import {
  getUpdateGoalDefaults,
  toUpdateGoalInput,
  type UpdateGoalFormValues,
} from "./goal-form-schema.js"
import { useGoalFormCopy } from "./use-goal-form-copy.js"

export type UpdateGoalProps = {
  orgId: string
  goalId: string
  onSuccess?: (goal: GoalDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateGoal({ orgId, goalId, onSuccess }: UpdateGoalProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { goal, isLoading, isError } = useGoal(orgId, goalId)
  const updateMutation = useUpdateGoalMutation(orgId)
  const copy = useGoalFormCopy("update", goal?.status ?? "DRAFT")
  const cycleSource = useReviewCycleOptions(orgId)
  const cycleCombobox = useAsyncComboboxCopy()
  const { getCycleName } = useCycleNames(orgId)

  if (isLoading) return null
  if (isError || !goal) return null

  const handleSubmit = async (values: UpdateGoalFormValues) => {
    setServerError(null)
    try {
      const res = await updateMutation.mutateAsync({
        orgId,
        goalId,
        data: toUpdateGoalInput(values, goal.status),
      })
      onSuccess?.(res.data as GoalDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <UpdateGoalForm
      copy={copy}
      defaultValues={getUpdateGoalDefaults(goal)}
      cycleSource={cycleSource}
      cycleCombobox={cycleCombobox}
      cycleInitialOption={
        goal.cycleId
          ? {
              id: goal.cycleId,
              name: getCycleName(goal.cycleId) ?? goal.cycleId,
            }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
