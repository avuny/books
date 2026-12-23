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
  useCancelActivityMutation,
} from "../activity-api.js"
import type { ActivityDto } from "../types.js"
import { CancelActivityForm } from "./cancel-activity-form.js"
import {
  toCancelActivityInput,
  type CancelActivityFormValues,
} from "./activity-form-schema.js"
import { useCancelActivityFormCopy } from "./use-activity-form-copy.js"

type CancelActivityProps = {
  orgId: string
  /** Only the id is used (the mutation path). */
  activity: Pick<ActivityDto, "id">
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (activity: ActivityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CancelActivity({
  orgId,
  activity,
  open,
  onOpenChange,
  onSuccess,
}: CancelActivityProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const cancelMutation = useCancelActivityMutation(orgId)
  const copy = useCancelActivityFormCopy()

  const close = () => onOpenChange(false)

  const handleSubmit = async (values: CancelActivityFormValues) => {
    setServerError(null)
    try {
      const response = await cancelMutation.mutateAsync({
        orgId,
        activityId: activity.id,
        data: toCancelActivityInput(values),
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
        <CancelActivityForm
          copy={copy}
          onSubmit={handleSubmit}
          isPending={cancelMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
