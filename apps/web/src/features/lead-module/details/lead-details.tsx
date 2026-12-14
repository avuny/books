import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { useCampaign } from "@/features/campaign-module/campaign-api"

import { ConvertLeadDialog } from "../convert/index.js"
import { DisqualifyLeadDialog, LeadButton } from "../forms/index.js"
import {
  useDeleteLeadMutation,
  useLead,
  useLeadAbilities,
  useMemberNames,
  useQualifyLeadMutation,
  useReopenLeadMutation,
} from "../lead-api.js"
import { allowedLeadActions } from "../lib/lead-transitions.js"
import { useLeadLabels } from "../lib/use-lead-labels.js"
import {
  LeadDetailsView,
  type LeadDetailsViewCopy,
} from "./lead-details-view.js"

export type LeadDetailsProps = {
  orgId: string
  leadId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
  /** The route decides where "View customer" goes. */
  onViewCustomer?: (partyId: string) => void
  /** The route decides where "View campaign" goes. */
  onViewCampaign?: (campaignId: string) => void
}

// Composition only: strings + API behavior wired into the pure view.
export function LeadDetails({
  orgId,
  leadId,
  onBack,
  onViewCustomer,
  onViewCampaign,
}: LeadDetailsProps) {
  const { t, i18n } = useTranslation("crm")
  const { lead, isLoading, error } = useLead(orgId, leadId)
  const abilities = useLeadAbilities(orgId)
  const { getStatusLabel, getSourceLabel } = useLeadLabels()
  const { getOwnerName } = useMemberNames(orgId)
  // First-touch attribution display (CAM-R2): the campaign name, when the
  // Lead has one. A failed lookup (e.g. no read:campaign) shows nothing.
  const { campaign } = useCampaign(orgId, lead?.campaignId ?? "", {
    enabled: Boolean(lead?.campaignId),
  })

  const [isDisqualifyOpen, setIsDisqualifyOpen] = useState(false)
  const [isConvertOpen, setIsConvertOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const qualifyMutation = useQualifyLeadMutation(orgId)
  const reopenMutation = useReopenLeadMutation(orgId)
  const deleteMutation = useDeleteLeadMutation(orgId)

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso))
    } catch {
      return iso
    }
  }

  const allowed = lead ? allowedLeadActions(lead.status) : null
  const convertedPartyId = lead?.convertedPartyId ?? null
  const attributedCampaignId = lead?.campaignId ?? null
  const busy =
    qualifyMutation.isPending ||
    reopenMutation.isPending ||
    deleteMutation.isPending

  const handleQualify = async () => {
    if (!lead) return
    setActionError(null)
    try {
      await qualifyMutation.mutateAsync({ orgId, leadId: lead.id })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleReopen = async () => {
    if (!lead) return
    setActionError(null)
    try {
      await reopenMutation.mutateAsync({ orgId, leadId: lead.id })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async () => {
    if (!lead) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, leadId: lead.id })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const copy: LeadDetailsViewCopy = {
    backLabel: t("details.back"),
    contactTitle: t("details.contactTitle"),
    contactNameLabel: t("fields.contactName.label"),
    companyLabel: t("fields.companyName.label"),
    emailLabel: t("fields.email.label"),
    phoneLabel: t("fields.phone.label"),
    sourceLabel: t("fields.source.label"),
    statusLabel: t("fields.status.label"),
    ownerLabel: t("fields.owner.label"),
    timelineTitle: t("details.timelineTitle"),
    timelineCreated: t("details.timelineCreated"),
    timelineCurrentStatus: t("details.timelineCurrentStatus"),
    disqualifiedReasonLabel: t("fields.disqualifiedReason.label"),
    convertedCustomerLabel: t("details.convertedCustomer"),
    viewCustomerLabel: t("details.viewCustomer"),
    campaignLabel: t("fields.campaign.label"),
    opportunitiesTitle: t("details.opportunitiesTitle"),
    noOpportunities: t("details.noOpportunities"),
    createdLabel: t("details.createdAt"),
    updatedLabel: t("details.updatedAt"),
  }

  const actions = lead ? (
    <>
      {allowed?.canQualify && abilities.canQualify ? (
        <Button type="button" onClick={handleQualify} disabled={busy}>
          {t("actions.qualify")}
        </Button>
      ) : null}
      {allowed?.canDisqualify && abilities.canUpdate ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setActionError(null)
            setIsDisqualifyOpen(true)
          }}
          disabled={busy}
        >
          {t("actions.disqualify")}
        </Button>
      ) : null}
      {allowed?.canReopen && abilities.canUpdate ? (
        <Button
          type="button"
          variant="outline"
          onClick={handleReopen}
          disabled={busy}
        >
          {t("actions.reopen")}
        </Button>
      ) : null}
      {allowed?.canConvert && abilities.canConvert ? (
        <Button
          type="button"
          onClick={() => {
            setActionError(null)
            setIsConvertOpen(true)
          }}
          disabled={busy}
        >
          {t("actions.convert")}
        </Button>
      ) : null}
      {abilities.canUpdate ? (
        <LeadButton orgId={orgId} leadId={lead.id} />
      ) : null}
      {abilities.canDelete ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDeleteError(null)
            setIsDeleteOpen(true)
          }}
          disabled={busy}
        >
          {t("actions.delete")}
        </Button>
      ) : null}
    </>
  ) : undefined

  return (
    <>
      {actionError ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <LeadDetailsView
        lead={lead}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={lead ? getStatusLabel(lead.status) : ""}
        sourceLabel={lead?.source ? getSourceLabel(lead.source) : ""}
        ownerName={lead ? getOwnerName(lead.ownerId) : null}
        unknownOwner={t("table.unknownOwner")}
        createdAt={lead ? formatDate(lead.createdAt) : ""}
        updatedAt={lead ? formatDate(lead.updatedAt) : ""}
        onBack={onBack}
        onViewCustomer={
          convertedPartyId && onViewCustomer
            ? () => onViewCustomer(convertedPartyId)
            : undefined
        }
        campaignName={campaign?.name ?? null}
        onViewCampaign={
          attributedCampaignId && onViewCampaign
            ? () => onViewCampaign(attributedCampaignId)
            : undefined
        }
        actions={actions}
      />

      {lead ? (
        <DisqualifyLeadDialog
          orgId={orgId}
          lead={lead}
          open={isDisqualifyOpen}
          onOpenChange={setIsDisqualifyOpen}
        />
      ) : null}

      {lead ? (
        <ConvertLeadDialog
          orgId={orgId}
          lead={lead}
          open={isConvertOpen}
          onOpenChange={setIsConvertOpen}
          onConverted={(partyId) => {
            setIsConvertOpen(false)
            onViewCustomer?.(partyId)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", {
            name: lead?.companyName ?? lead?.contactName ?? "",
          })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
