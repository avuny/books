import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useLeaveTypeOptions } from "@/features/leave-module/leave-api.js"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy.js"
import { useCreateSelfServiceLeaveRequestMutation } from "../self-service-api.js"
import { selfServiceValidationCopy } from "./self-service-form-validation.js"
import { SelfServiceLeaveRequestForm } from "./self-service-leave-request-form.js"
import {
  getCreateSelfServiceLeaveRequestDefaults,
  toCreateSelfServiceLeaveRequestInput,
  type SelfServiceLeaveRequestFormValues,
} from "./self-service-leave-request-form-schema.js"

export type CreateSelfServiceLeaveRequestProps = {
  orgId: string
  onSuccess?: () => void
  onCancel: () => void
}

// Composition only: strings + API behavior wired into the pure form.
// No live day-count preview in v1: there is no /me preview endpoint,
// and the form must not send an employeeId (R1). The server validates
// dates, overlap and balance on create; the balances list above the
// form shows the available balance per type.
export function CreateSelfServiceLeaveRequest({
  orgId,
  onSuccess,
  onCancel,
}: CreateSelfServiceLeaveRequestProps) {
  const { t } = useTranslation("self-service")
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateSelfServiceLeaveRequestMutation(orgId)
  // Leave-type picker reused from the leave module (same component and
  // options source as the leave module's own form).
  const leaveTypeSource = useLeaveTypeOptions(orgId)
  const leaveTypeCombobox = useAsyncComboboxCopy()

  const handleSubmit = async (values: SelfServiceLeaveRequestFormValues) => {
    setServerError(null)
    try {
      await createMutation.mutateAsync({
        orgId,
        data: toCreateSelfServiceLeaveRequestInput(values),
      })
      onSuccess?.()
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  const halfDayOptions = [
    {
      value: "full" as const,
      label: t("leaveForm.fields.startHalfDay.options.full"),
    },
    {
      value: "half" as const,
      label: t("leaveForm.fields.startHalfDay.options.half"),
    },
  ]

  return (
    <SelfServiceLeaveRequestForm
      copy={{
        title: t("leaveForm.title"),
        description: t("leaveForm.description"),
        leaveType: {
          label: t("leaveForm.fields.leaveType.label"),
          description: t("leaveForm.fields.leaveType.hint"),
          placeholder: t("leaveForm.fields.leaveType.placeholder"),
        },
        startDate: {
          label: t("leaveForm.fields.startDate.label"),
          description: t("leaveForm.fields.startDate.hint"),
        },
        endDate: {
          label: t("leaveForm.fields.endDate.label"),
          description: t("leaveForm.fields.endDate.hint"),
        },
        startHalfDay: {
          label: t("leaveForm.fields.startHalfDay.label"),
          description: t("leaveForm.fields.startHalfDay.hint"),
          options: halfDayOptions,
        },
        endHalfDay: {
          label: t("leaveForm.fields.endHalfDay.label"),
          description: t("leaveForm.fields.endHalfDay.hint"),
          options: halfDayOptions,
        },
        reason: {
          label: t("leaveForm.fields.reason.label"),
          description: t("leaveForm.fields.reason.hint"),
          placeholder: t("leaveForm.fields.reason.placeholder"),
        },
        insufficientBalance: t("leaveForm.insufficientBalance"),
        submitLabel: t("leaveForm.submitLabel"),
        submittingLabel: t("leaveForm.submittingLabel"),
        cancelLabel: t("actions.cancel"),
        validation: selfServiceValidationCopy(t),
      }}
      defaultValues={getCreateSelfServiceLeaveRequestDefaults()}
      leaveTypeSource={leaveTypeSource}
      leaveTypeCombobox={leaveTypeCombobox}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      isPending={createMutation.isPending}
      errorMessage={serverError}
    />
  )
}
