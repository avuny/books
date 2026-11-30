import { useState } from "react"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  normalizeActivity,
  useActivity,
  useMemberOptions,
  useUpdateActivityMutation,
} from "../activity-api.js"
import type { ActivityDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { UpdateActivityForm } from "./update-activity-form.js"
import {
  getUpdateActivityDefaults,
  toUpdateActivityInput,
  type UpdateActivityFormValues,
} from "./activity-form-schema.js"
import { useActivityFormCopy } from "./use-activity-form-copy.js"

type UpdateActivityProps = {
  orgId: string
  activityId: string
  onSuccess?: (activity: ActivityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateActivity({
  orgId,
  activityId,
  onSuccess,
}: UpdateActivityProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { activity, isLoading, error } = useActivity(orgId, activityId)
  const updateMutation = useUpdateActivityMutation(orgId)
  const copy = useActivityFormCopy("update")
  const comboboxCopy = useAsyncComboboxCopy()
  const assigneeSource = useMemberOptions(orgId)

  const handleSubmit = async (values: UpdateActivityFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        activityId,
        data: toUpdateActivityInput(values),
      })
      onSuccess?.(normalizeActivity(response.data))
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

  if (!activity) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error ? parseApiError(error).message : null}
      </p>
    )
  }

  return (
    <UpdateActivityForm
      copy={copy}
      defaultValues={getUpdateActivityDefaults(activity)}
      assigneeSource={assigneeSource}
      comboboxCopy={comboboxCopy}
      isTask={activity.type === "TASK"}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
