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

import { normalizeLead, useDisqualifyLeadMutation } from "../lead-api.js"
import type { DisqualifyLeadInput, LeadDto } from "../types.js"
import { DisqualifyLeadForm } from "./disqualify-lead-form.js"

export type DisqualifyLeadDialogProps = {
  orgId: string
  lead: LeadDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (lead: LeadDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function DisqualifyLeadDialog({
  orgId,
  lead,
  open,
  onOpenChange,
  onSuccess,
}: DisqualifyLeadDialogProps) {
  const { t } = useTranslation("crm")
  const [serverError, setServerError] = useState<string | null>(null)
  const disqualifyMutation = useDisqualifyLeadMutation(orgId)
  const close = () => onOpenChange(false)
  const displayName = lead.companyName ?? lead.contactName

  const handleSubmit = async (values: DisqualifyLeadInput) => {
    setServerError(null)
    try {
      const response = await disqualifyMutation.mutateAsync({
        orgId,
        leadId: lead.id,
        data: values,
      })
      close()
      onSuccess?.(normalizeLead(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("disqualify.title")}</DialogTitle>
          <DialogDescription>
            {t("disqualify.description", { name: displayName })}
          </DialogDescription>
        </DialogHeader>

        <DisqualifyLeadForm
          copy={{
            title: t("disqualify.title"),
            description: t("disqualify.description", { name: displayName }),
            reason: {
              label: t("fields.disqualifiedReason.label"),
              placeholder: t("fields.disqualifiedReason.placeholder"),
            },
            submitLabel: t("disqualify.submitLabel"),
            submittingLabel: t("disqualify.submittingLabel"),
          }}
          onSubmit={handleSubmit}
          isPending={disqualifyMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
