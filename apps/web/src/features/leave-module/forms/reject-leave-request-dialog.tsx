import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import {
  normalizeLeaveRequest,
  useDecideLeaveRequestMutation,
} from "../leave-api.js"
import type { LeaveRequestDto } from "../types.js"
import { leaveValidationCopy } from "./leave-form-validation.js"
import { RejectLeaveRequestForm } from "./reject-leave-request-form.js"
import type { RejectLeaveRequestFormCopy } from "./reject-leave-request-form-types.js"

export type RejectLeaveRequestDialogProps = {
  orgId: string
  request: LeaveRequestDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (request: LeaveRequestDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function RejectLeaveRequestDialog({
  orgId,
  request,
  open,
  onOpenChange,
  onSuccess,
}: RejectLeaveRequestDialogProps) {
  const { t } = useTranslation("leave")
  const [serverError, setServerError] = useState<string | null>(null)
  const decideMutation = useDecideLeaveRequestMutation(orgId)

  const copy: RejectLeaveRequestFormCopy = {
    validation: leaveValidationCopy(t),
    title: t("reject.title"),
    description: t("reject.description").replace(
      "{name}",
      `${request.startDate} – ${request.endDate}`
    ),
    reason: {
      label: t("fields.reason.label"),
      placeholder: t("fields.reason.placeholder"),
      required: true,
    },
    submitLabel: t("reject.submitLabel"),
    submittingLabel: t("reject.submittingLabel"),
  }

  const handleSubmit = async (values: { reason: string }) => {
    setServerError(null)
    try {
      // A rejection is a decision, not a separate endpoint: the form's
      // reason becomes the decision note. D-LVE-8: the rejection logs
      // `hr_leave_request.updated` (there is no `rejected` event).
      const response = await decideMutation.mutateAsync({
        orgId,
        requestId: request.id,
        data: { decision: "REJECTED", note: values.reason },
      })
      onOpenChange(false)
      onSuccess?.(normalizeLeaveRequest(response.data.request))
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

        <RejectLeaveRequestForm
          copy={copy}
          onSubmit={handleSubmit}
          isPending={decideMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
