import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTablePagination,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCampaignRecipientsQuery,
  useRemoveCampaignRecipientMutation,
} from "../campaign-api.js"
import type { CampaignRecipientDto } from "../types.js"
import { AddRecipientDialog } from "../forms/index.js"
import { CampaignRecipientsView } from "./campaign-recipients-view.js"

export type CampaignRecipientsProps = {
  orgId: string
  campaignId: string
  /** The user may add/remove recipients: update permission + DRAFT/ACTIVE campaign. */
  canManage: boolean
}

// Composition only: strings + API behavior wired into the pure view.
export function CampaignRecipients({
  orgId,
  campaignId,
  canManage,
}: CampaignRecipientsProps) {
  const { t, i18n } = useTranslation("campaign")
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [recipientToRemove, setRecipientToRemove] =
    useState<CampaignRecipientDto | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)

  const { recipients, total, isLoading, isError, error } =
    useCampaignRecipientsQuery(orgId, campaignId, { page, pageSize })
  const removeMutation = useRemoveCampaignRecipientMutation(orgId)
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  const formatDate = useCallback(
    (iso: string) => {
      try {
        return new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "medium",
        }).format(new Date(iso))
      } catch {
        return iso
      }
    },
    [i18n.language]
  )

  // The recipient list is small; pagination only renders when needed.
  const paginationCopy = {
    navLabel: t("pagination.nav"),
    previous: t("pagination.previous"),
    next: t("pagination.next"),
    rowsPerPage: t("pagination.rowsPerPage"),
    summary: ({
      from,
      to,
      total: count,
    }: {
      from: number
      to: number
      total: number
    }) => t("pagination.summary", { from, to, total: count }),
    pageOf: (pageNumber: number, count: number) =>
      t("pagination.pageOf", { page: pageNumber, pageCount: count }),
    pageLabel: (pageNumber: number) =>
      t("pagination.goTo", { page: pageNumber }),
  }

  const closeRemoveDialog = () => {
    setRecipientToRemove(null)
    setRemoveError(null)
  }

  const handleRemove = async () => {
    if (!recipientToRemove) return
    setRemoveError(null)
    try {
      await removeMutation.mutateAsync({
        orgId,
        campaignId,
        recipientId: recipientToRemove.id,
      })
      closeRemoveDialog()
    } catch (e) {
      setRemoveError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <CampaignRecipientsView
        recipients={recipients}
        isLoading={isLoading}
        errorMessage={isError ? (parseApiError(error).message ?? null) : null}
        copy={{
          title: t("details.recipientsTitle"),
          empty: t("recipients.empty"),
          addLabel: t("actions.addRecipient"),
          removeLabel: t("actions.removeRecipient"),
          kindLabel: t("recipients.kindLabel"),
          createdLabel: t("details.createdAt"),
          leadKind: t("recipients.lead"),
          partyKind: t("recipients.party"),
        }}
        formatDate={formatDate}
        canManage={canManage}
        onAdd={canManage ? () => setIsAddOpen(true) : undefined}
        onRemove={
          canManage ? (recipient) => setRecipientToRemove(recipient) : undefined
        }
      />

      {total > pageSize ? (
        <DataTablePagination
          page={page}
          pageCount={pageCount}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          copy={paginationCopy}
        />
      ) : null}

      <AddRecipientDialog
        orgId={orgId}
        campaignId={campaignId}
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
      />

      <ConfirmDialog
        open={recipientToRemove !== null}
        onOpenChange={(open) => {
          if (!open) closeRemoveDialog()
        }}
        title={t("recipients.removeTitle")}
        description={
          removeError ??
          t("recipients.removeDescription", {
            name: recipientToRemove?.addresseeName ?? "",
          })
        }
        confirmLabel={t("actions.removeRecipient")}
        cancelLabel={t("actions.cancel")}
        isLoading={removeMutation.isPending}
        onConfirm={handleRemove}
      />
    </div>
  )
}
