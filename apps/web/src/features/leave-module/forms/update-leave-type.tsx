import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeLeaveType,
  useLeaveType,
  useUpdateLeaveTypeMutation,
} from "../leave-api.js"
import type { LeaveTypeDto } from "../types.js"
import { LeaveTypeForm } from "./leave-type-form.js"
import {
  getUpdateLeaveTypeDefaults,
  toUpdateLeaveTypeInput,
  type LeaveTypeFormValues,
} from "./leave-type-form-schema.js"
import { useLeaveTypeFormCopy } from "./use-leave-type-form-copy.js"

export type UpdateLeaveTypeProps = {
  orgId: string
  leaveTypeId: string
  onSuccess?: (leaveType: LeaveTypeDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateLeaveType({
  orgId,
  leaveTypeId,
  onSuccess,
}: UpdateLeaveTypeProps) {
  const { t } = useTranslation("leave")
  const { leaveType, isLoading, error } = useLeaveType(orgId, leaveTypeId)
  const [serverError, setServerError] = useState<string | null>(null)
  const updateMutation = useUpdateLeaveTypeMutation(orgId)
  const copy = useLeaveTypeFormCopy("update")

  const handleSubmit = async (values: LeaveTypeFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        typeId: leaveTypeId,
        data: toUpdateLeaveTypeInput(values),
      })
      onSuccess?.(normalizeLeaveType(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t("loading")}
      </p>
    )
  }

  if (error || !leaveType) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {parseApiError(error).message || t("errors.HR_LEAVE_TYPE_NOT_FOUND")}
      </p>
    )
  }

  return (
    <LeaveTypeForm
      copy={copy}
      defaultValues={getUpdateLeaveTypeDefaults(leaveType)}
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
    />
  )
}
