import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useActivateCampaignMutation,
  useCampaign,
  useCampaignAbilities,
  useCancelCampaignMutation,
  useCompleteCampaignMutation,
  useDeleteCampaignMutation,
  useMemberNames,
} from "../campaign-api.js"
import { formatMinorAmount } from "../lib/format-money.js"
import { allowedCampaignActions } from "../lib/campaign-transitions.js"
import { useCampaignLabels } from "../lib/use-campaign-labels.js"
import { CampaignButton } from "../forms/index.js"
import { CampaignRecipients } from "./campaign-recipients.js"
import { CampaignReport } from "./campaign-report.js"
import {
  CampaignDetailsView,
  type CampaignDetailsViewCopy,
} from "./campaign-details-view.js"

export type CampaignDetailsProps = {
  orgId: string
  campaignId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

type LifecycleAction = "activate" | "complete" | "cancel"

// Composition only: strings + API behavior wired into the pure view.
export function CampaignDetails({
  orgId,
  campaignId,
  onBack,
}: CampaignDetailsProps) {
  const { t, i18n } = useTranslation("campaign")
  const { campaign, isLoading, error } = useCampaign(orgId, campaignId)
  const abilities = useCampaignAbilities(orgId)
  const { getStatusLabel, getChannelLabel } = useCampaignLabels()
  const { getOwnerName } = useMemberNames(orgId)

  const [confirmAction, setConfirmAction] = useState<LifecycleAction | null>(
    null
  )
  const [actionError, setActionError] = useState<string | null>(null)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const activateMutation = useActivateCampaignMutation(orgId)
  const completeMutation = useCompleteCampaignMutation(orgId)
  const cancelMutation = useCancelCampaignMutation(orgId)
  const deleteMutation = useDeleteCampaignMutation(orgId)

  const formatDateTime = useCallback(
    (iso: string) => {
      try {
        return new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(iso))
      } catch {
        return iso
      }
    },
    [i18n.language]
  )

  const formatDay = useCallback(
    (day: string) => {
      try {
        return new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "medium",
        }).format(new Date(`${day}T00:00:00`))
      } catch {
        return day
      }
    },
    [i18n.language]
  )

  const allowed = campaign ? allowedCampaignActions(campaign.status) : null
  const busy =
    activateMutation.isPending ||
    completeMutation.isPending ||
    cancelMutation.isPending ||
    deleteMutation.isPending

  const runLifecycle = async (action: LifecycleAction) => {
    if (!campaign) return
    setActionError(null)
    try {
      if (action === "activate") {
        await activateMutation.mutateAsync({ orgId, campaignId: campaign.id })
      } else if (action === "complete") {
        await completeMutation.mutateAsync({ orgId, campaignId: campaign.id })
      } else {
        await cancelMutation.mutateAsync({ orgId, campaignId: campaign.id })
      }
      setConfirmAction(null)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async () => {
    if (!campaign) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, campaignId: campaign.id })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const confirmCopy = confirmAction
    ? {
        title: t(`${confirmAction}.title`),
        description: t(`${confirmAction}.description`, {
          name: campaign?.name ?? "",
        }),
        submitLabel: t(`${confirmAction}.submitLabel`),
        submittingLabel: t(`${confirmAction}.submittingLabel`),
      }
    : null

  const copy: CampaignDetailsViewCopy = {
    backLabel: t("details.back"),
    channelLabel: t("fields.channel.label"),
    statusLabel: t("fields.status.label"),
    datesLabel: t("details.dates"),
    costLabel: t("details.cost"),
    currencyLabel: t("details.currency"),
    ownerLabel: t("details.owner"),
    createdLabel: t("details.createdAt"),
    updatedLabel: t("details.updatedAt"),
  }

  const actions = campaign ? (
    <>
      {allowed?.canActivate && abilities.canUpdate ? (
        <Button
          type="button"
          onClick={() => {
            setActionError(null)
            setConfirmAction("activate")
          }}
          disabled={busy}
        >
          {t("actions.activate")}
        </Button>
      ) : null}
      {allowed?.canComplete && abilities.canUpdate ? (
        <Button
          type="button"
          onClick={() => {
            setActionError(null)
            setConfirmAction("complete")
          }}
          disabled={busy}
        >
          {t("actions.complete")}
        </Button>
      ) : null}
      {allowed?.canCancel && abilities.canUpdate ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setActionError(null)
            setConfirmAction("cancel")
          }}
          disabled={busy}
        >
          {t("actions.cancel")}
        </Button>
      ) : null}
      {abilities.canUpdate ? (
        <CampaignButton orgId={orgId} campaignId={campaign.id} />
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

  const canManageRecipients =
    abilities.canUpdate &&
    (campaign?.status === "DRAFT" || campaign?.status === "ACTIVE")

  return (
    <>
      {actionError ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <CampaignDetailsView
        campaign={campaign}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={campaign ? getStatusLabel(campaign.status) : ""}
        channelLabel={campaign ? getChannelLabel(campaign.channel) : ""}
        ownerName={campaign ? getOwnerName(campaign.ownerId) : null}
        unknownOwner={t("table.unknownOwner")}
        cost={
          campaign && campaign.costMinor !== null && campaign.currencyCode
            ? formatMinorAmount(
                campaign.costMinor,
                campaign.currencyCode,
                i18n.language
              )
            : t("details.unknownCost")
        }
        dates={
          campaign?.startDate || campaign?.endDate
            ? [
                campaign?.startDate ? formatDay(campaign.startDate) : null,
                campaign?.endDate ? formatDay(campaign.endDate) : null,
              ]
                .filter(Boolean)
                .join(" – ")
            : "—"
        }
        createdAt={campaign ? formatDateTime(campaign.createdAt) : ""}
        updatedAt={campaign ? formatDateTime(campaign.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
        report={
          campaign ? (
            <CampaignReport orgId={orgId} campaignId={campaign.id} />
          ) : undefined
        }
        recipients={
          campaign ? (
            <CampaignRecipients
              orgId={orgId}
              campaignId={campaign.id}
              canManage={canManageRecipients}
            />
          ) : undefined
        }
      />

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null)
            setActionError(null)
          }
        }}
        title={confirmCopy?.title ?? ""}
        description={actionError ?? confirmCopy?.description ?? ""}
        confirmLabel={confirmCopy?.submitLabel ?? ""}
        cancelLabel={t("actions.cancel")}
        isLoading={
          activateMutation.isPending ||
          completeMutation.isPending ||
          cancelMutation.isPending
        }
        onConfirm={() => {
          if (confirmAction) void runLifecycle(confirmAction)
        }}
      />

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("delete.title")}
        description={
          deleteError ?? t("delete.description", { name: campaign?.name ?? "" })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
