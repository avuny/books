import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  useCampaignAbilities,
  useCampaignListQuery,
  useDeleteCampaignMutation,
  useMemberNames,
} from "../campaign-api.js"
import { formatMinorAmount } from "../lib/format-money.js"
import { useCampaignLabels } from "../lib/use-campaign-labels.js"
import { CAMPAIGN_CHANNELS, CAMPAIGN_STATUSES } from "../types.js"
import type {
  CampaignChannel,
  CampaignListItemDto,
  CampaignScope,
  CampaignStatus,
} from "../types.js"
import { CampaignButton, CampaignDialog } from "../forms/index.js"
import {
  createCampaignColumns,
  type CampaignColumnsCopy,
} from "./campaign-columns.js"
import { CampaignMobileCard } from "./campaign-mobile-card.js"

const SCOPES: readonly CampaignScope[] = ["all", ...CAMPAIGN_STATUSES]

export type CampaignListProps = {
  orgId: string
  /** The route decides how to navigate to the campaign page. */
  onViewCampaign: (campaignId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function CampaignList({ orgId, onViewCampaign }: CampaignListProps) {
  const { t, i18n } = useTranslation("campaign")

  /* state */
  const [scope, setScope] = useState<CampaignScope>("all")
  const [search, setSearch] = useState("")
  const [channel, setChannel] = useState<CampaignChannel | "">("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [campaignToEdit, setCampaignToEdit] =
    useState<CampaignListItemDto | null>(null)
  const [campaignToDelete, setCampaignToDelete] =
    useState<CampaignListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { campaigns, total, isLoading, isError, error, refetch } = useCampaignListQuery(
    orgId,
    {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      channel: channel || undefined,
      search,
    }
  )
  const abilities = useCampaignAbilities(orgId)
  const { getStatusLabel, getChannelLabel } = useCampaignLabels()
  const { getOwnerName } = useMemberNames(orgId)
  const deleteMutation = useDeleteCampaignMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && campaigns.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, campaigns.length, pagination.pageIndex])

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

  const formatDates = useCallback(
    (startDate: string | null, endDate: string | null) => {
      if (!startDate && !endDate) return "—"
      if (startDate && endDate)
        return `${formatDay(startDate)} – ${formatDay(endDate)}`
      return formatDay(startDate ?? endDate ?? "")
    },
    [formatDay]
  )

  const formatCost = useCallback(
    (costMinor: string | null, currencyCode: string | null) => {
      if (costMinor === null || currencyCode === null) return "—"
      return formatMinorAmount(costMinor, currencyCode, i18n.language)
    },
    [i18n.language]
  )

  const hasActiveFilters = channel !== ""
  const clearFilters = useCallback(() => {
    setChannel("")
    resetPage()
  }, [resetPage])

  /* row actions: view → edit → delete (destructive, separated) */
  const getActions = useCallback(
    (campaign: CampaignListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewCampaign(campaign.id),
        },
      ]
      if (abilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setCampaignToEdit(campaign),
        })
      }
      if (abilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setCampaignToDelete(campaign),
        })
      }
      return actions
    },
    [t, onViewCampaign, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: CampaignColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      channel: t("table.channel"),
      status: t("table.status"),
      dates: t("table.dates"),
      cost: t("table.cost"),
      recipients: t("table.recipients"),
      attributedLeads: t("table.attributedLeads"),
      owner: t("table.owner"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor", { name }),
      getStatusLabel,
      getChannelLabel,
      getOwnerName,
      unknownOwner: t("table.unknownOwner"),
      formatCost,
      formatDates,
      formatDate,
    }),
    [
      t,
      getStatusLabel,
      getChannelLabel,
      getOwnerName,
      formatCost,
      formatDates,
      formatDate,
    ]
  )

  const columns = useMemo(
    () => createCampaignColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<CampaignListItemDto>({
    data: campaigns,
    columns,
    getRowId: (campaign) => campaign.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setCampaignToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!campaignToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        campaignId: campaignToDelete.id,
      })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("list.description")}</p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.tabs.aria")}
        value={scope}
        onValueChange={(value) => {
          const next = SCOPES.find((item) => item === value)
          if (!next) return
          setScope(next)
          resetPage()
        }}
        tabs={SCOPES.map((item) => ({
          value: item,
          label:
            item === "all"
              ? t("list.tabs.all")
              : t(`list.tabs.${item as CampaignStatus}`),
        }))}
      />

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={(next) => {
              setSearch(next)
              resetPage()
            }}
            placeholder={t("list.search.placeholder")}
            clearLabel={t("list.search.clear")}
          />
        }
        actions={abilities.canCreate ? <CampaignButton orgId={orgId} /> : null}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={channel === "" ? "all" : channel}
          onValueChange={(value) => {
            setChannel(
              !value || value === "all" ? "" : (value as CampaignChannel)
            )
            resetPage()
          }}
        >
          <SelectTrigger
            className="w-[180px]"
            aria-label={t("list.filters.channel")}
          >
            <SelectValue placeholder={t("list.filters.channel")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.filters.allChannels")}</SelectItem>
            {CAMPAIGN_CHANNELS.map((value) => (
              <SelectItem key={value} value={value}>
                {getChannelLabel(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasActiveFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
          >
            {t("list.filters.clear")}
          </Button>
        ) : null}
      </div>

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}
        errorState={
          // A failed fetch is not "nothing here yet" (#1049): say the request
          // failed and offer a retry instead of the empty copy.
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="campaign-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="campaign-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(campaign) => onViewCampaign(campaign.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <CampaignMobileCard
            campaign={row.original}
            copy={{
              channelLabel: t("table.channel"),
              costLabel: t("table.cost"),
              recipientsLabel: t("table.recipients"),
              attributedLeadsLabel: t("table.attributedLeads"),
              createdLabel: t("table.created"),
              getStatusLabel,
              getChannelLabel,
              formatCost,
              formatDate,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              name: row.original.name,
            })}
            onClick={() => onViewCampaign(row.original.id)}
          />
        )}
        footer={
          <DataTablePagination
            {...paginationProps}
            copy={{
              navLabel: t("pagination.nav"),
              previous: t("pagination.previous"),
              next: t("pagination.next"),
              rowsPerPage: t("pagination.rowsPerPage"),
              summary: ({ from, to, total: count }) =>
                t("pagination.summary", { from, to, total: count }),
              pageOf: (page, pageCount) =>
                t("pagination.pageOf", { page, pageCount }),
              pageLabel: (page) => t("pagination.goTo", { page }),
            }}
          />
        }
      />

      {campaignToEdit ? (
        <CampaignDialog
          orgId={orgId}
          campaignId={campaignToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setCampaignToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={campaignToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", { name: campaignToDelete?.name ?? "" })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
