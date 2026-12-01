import { useState } from "react"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import {
  normalizeActivity,
  useCompleteActivityMutation,
  useMemberOptions,
} from "../activity-api.js"
import type { ActivityDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { CompleteActivityForm } from "./complete-activity-form.js"
import {
  toCompleteActivityInput,
  type CompleteActivityFormValues,
} from "./activity-form-schema.js"
import { useCompleteActivityFormCopy } from "./use-activity-form-copy.js"

type CompleteActivityProps = {
  orgId: string
  /** Only the id is used (the mutation path). */
  activity: Pick<ActivityDto, "id">
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (activity: ActivityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
// Completing never changes the parent record's status (ACT-R3).
export function CompleteActivity({
  orgId,
  activity,
  open,
  onOpenChange,
  onSuccess,
}: CompleteActivityProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const completeMutation = useCompleteActivityMutation(orgId)
  const copy = useCompleteActivityFormCopy()
  const comboboxCopy = useAsyncComboboxCopy()
  const assigneeSource = useMemberOptions(orgId)

  const close = () => onOpenChange(false)

  const handleSubmit = async (values: CompleteActivityFormValues) => {
    setServerError(null)
    try {
      const response = await completeMutation.mutateAsync({
        orgId,
        activityId: activity.id,
        data: toCompleteActivityInput(values),
      })
      close()
      onSuccess?.(normalizeActivity(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <CompleteActivityForm
          copy={copy}
          assigneeSource={assigneeSource}
          comboboxCopy={comboboxCopy}
          onSubmit={handleSubmit}
          isPending={completeMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
