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
import { usePartyOptions } from "@/features/party-module/options"

import {
  useAddCampaignRecipientMutation,
  useLeadOptions,
} from "../campaign-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import {
  AddRecipientForm,
  type AddRecipientFormValues,
} from "./add-recipient-form.js"

export type AddRecipientDialogProps = {
  orgId: string
  campaignId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

// Composition only: strings + API behavior wired into the pure form.
export function AddRecipientDialog({
  orgId,
  campaignId,
  open,
  onOpenChange,
  onSuccess,
}: AddRecipientDialogProps) {
  const { t } = useTranslation("campaign")
  const [serverError, setServerError] = useState<string | null>(null)
  const addMutation = useAddCampaignRecipientMutation(orgId)
  const leadSource = useLeadOptions(orgId)
  const partySource = usePartyOptions(orgId, "CUSTOMER")
  const comboboxCopy = useAsyncComboboxCopy()
  const close = () => onOpenChange(false)

  const handleSubmit = async (values: AddRecipientFormValues) => {
    setServerError(null)
    try {
      // The endpoint returns the updated campaign (recipientCount bumped),
      // not the recipient row; the list refreshes via invalidation.
      await addMutation.mutateAsync({
        orgId,
        campaignId,
        data:
          values.kind === "lead"
            ? { leadId: values.addresseeId }
            : { partyId: values.addresseeId },
      })
      close()
      onSuccess?.()
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("recipients.addTitle")}</DialogTitle>
          <DialogDescription>
            {t("recipients.addDescription")}
          </DialogDescription>
        </DialogHeader>

        <AddRecipientForm
          copy={{
            title: t("recipients.addTitle"),
            description: t("recipients.addDescription"),
            validation: { invalidId: t("validation.invalidId") },
            kind: {
              label: t("recipients.kindLabel"),
              placeholder: t("recipients.kindPlaceholder"),
              options: [
                { value: "lead", label: t("recipients.lead") },
                { value: "party", label: t("recipients.party") },
              ],
            },
            leadAddressee: {
              label: t("recipients.lead"),
              placeholder: t("recipients.searchLead"),
            },
            partyAddressee: {
              label: t("recipients.party"),
              placeholder: t("recipients.searchParty"),
            },
            submitLabel: t("actions.addRecipient"),
            submittingLabel: t("actions.addRecipient"),
          }}
          leadSource={leadSource}
          partySource={partySource}
          comboboxCopy={comboboxCopy}
          onSubmit={handleSubmit}
          isPending={addMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
