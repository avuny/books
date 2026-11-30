import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { usePartyLabels } from "@/features/party-module"

import {
  normalizeLead,
  useConvertLeadMutation,
  useSalesEnabled,
} from "../lead-api.js"
import { buildConvertPreview } from "../lib/lead-preview.js"
import type { LeadDto } from "../types.js"
import {
  ConvertLeadDialogView,
  type ConvertLeadDialogViewCopy,
} from "./convert-lead-dialog-view.js"

export type ConvertLeadDialogProps = {
  orgId: string
  lead: LeadDto
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the new Party id on success; the route decides where to go. */
  onConverted?: (partyId: string) => void
}

// Composition only: strings + API behavior wired into the pure view.
export function ConvertLeadDialog({
  orgId,
  lead,
  open,
  onOpenChange,
  onConverted,
}: ConvertLeadDialogProps) {
  const { t } = useTranslation("crm")
  const { t: tParty } = useTranslation("party")
  const { getTypeLabel } = usePartyLabels()
  const { salesEnabled } = useSalesEnabled(orgId)
  const convertMutation = useConvertLeadMutation(orgId)
  const [serverError, setServerError] = useState<string | null>(null)

  const preview = useMemo(() => buildConvertPreview(lead), [lead])

  const handleConfirm = async () => {
    setServerError(null)
    try {
      const response = await convertMutation.mutateAsync({
        orgId,
        leadId: lead.id,
      })
      const updated = normalizeLead(response.data)
      onOpenChange(false)
      // Defensive: the server always sets convertedPartyId on success, but
      // if it ever came back null there is nowhere to navigate to — the
      // list/detail invalidation already shows the lead as CONVERTED.
      if (updated.convertedPartyId) onConverted?.(updated.convertedPartyId)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  const copy: ConvertLeadDialogViewCopy = {
    description: t("convert.description", { name: preview.displayName }),
    note: t("convert.note"),
    previewTitle: t("convert.preview.title"),
    previewNameLabel: t("convert.preview.name"),
    previewEmailLabel: t("convert.preview.email"),
    previewPhoneLabel: t("convert.preview.phone"),
    primaryEmailLabel: tParty("contacts.emails.primary"),
    primaryPhoneLabel: tParty("contacts.phones.primary"),
    partyTypeLabel: getTypeLabel(preview.partyType),
    salesEnabledNote: t("convert.salesEnabledNote"),
    salesDisabledNotice: t("convert.salesDisabledNotice"),
    submitLabel: t("convert.submitLabel"),
    submittingLabel: t("convert.submittingLabel"),
    cancelLabel: t("actions.cancel"),
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setServerError(null)
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The view's own copy names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("convert.title")}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        <ConvertLeadDialogView
          preview={preview}
          salesEnabled={salesEnabled}
          copy={copy}
          isPending={convertMutation.isPending}
          errorMessage={serverError}
          onConfirm={handleConfirm}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
