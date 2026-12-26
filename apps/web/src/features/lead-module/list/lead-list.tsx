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

import { LeadButton, LeadDialog } from "../forms/index.js"
import {
  useDeleteLeadMutation,
  useLeadAbilities,
  useLeadListQuery,
  useMemberFilterOptions,
  useMemberNames,
} from "../lead-api.js"
import { useLeadLabels } from "../lib/use-lead-labels.js"
import { LEAD_SOURCES, LEAD_STATUSES } from "../types.js"
import type {
  LeadListItemDto,
  LeadScope,
  LeadSource,
  LeadStatus,
} from "../types.js"
import { createLeadColumns, type LeadColumnsCopy } from "./lead-columns.js"
import { LeadMobileCard } from "./lead-mobile-card.js"

const SCOPES: readonly LeadScope[] = ["all", ...LEAD_STATUSES]

export type LeadListProps = {
  orgId: string
  /** The route decides how to navigate to the lead page. */
  onViewLead: (leadId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function LeadList({ orgId, onViewLead }: LeadListProps) {
  const { t, i18n } = useTranslation("crm")

  /* state */
  const [scope, setScope] = useState<LeadScope>("all")
  const [search, setSearch] = useState("")
  const [ownerId, setOwnerId] = useState<string>("")
  const [source, setSource] = useState<LeadSource | "">("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [leadToEdit, setLeadToEdit] = useState<LeadListItemDto | null>(null)
  const [leadToDelete, setLeadToDelete] = useState<LeadListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { leads, total, isLoading, isError, error, refetch } = useLeadListQuery(
    orgId,
    {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      ownerId: ownerId || undefined,
      source: source || undefined,
    }
  )
  const abilities = useLeadAbilities(orgId)
  const { getStatusLabel, getSourceLabel } = useLeadLabels()
  const { getOwnerName } = useMemberNames(orgId)
  const { members } = useMemberFilterOptions(orgId)
  const deleteMutation = useDeleteLeadMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && leads.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, leads.length, pagination.pageIndex])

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

  const hasActiveFilters = ownerId !== "" || source !== ""
  const clearFilters = useCallback(() => {
    setOwnerId("")
    setSource("")
    resetPage()
  }, [resetPage])

  /* row actions: view → edit → delete (destructive, separated) */
  const getActions = useCallback(
    (lead: LeadListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewLead(lead.id),
        },
      ]
      if (abilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setLeadToEdit(lead),
        })
      }
      if (abilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setLeadToDelete(lead),
        })
      }
      return actions
    },
    [t, onViewLead, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: LeadColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      company: t("table.company"),
      source: t("table.source"),
      status: t("table.status"),
      owner: t("table.owner"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor", { name }),
      getStatusLabel,
      getSourceLabel: (value: LeadSource | null) =>
        value ? getSourceLabel(value) : "",
      getOwnerName,
      unknownOwner: t("table.unknownOwner"),
      formatDate,
    }),
    [t, getStatusLabel, getSourceLabel, getOwnerName, formatDate]
  )

  const columns = useMemo(
    () => createLeadColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<LeadListItemDto>({
    data: leads,
    columns,
    getRowId: (lead) => lead.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setLeadToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!leadToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, leadId: leadToDelete.id })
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
              : t(`list.tabs.${item as LeadStatus}`),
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
        actions={abilities.canCreate ? <LeadButton orgId={orgId} /> : null}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={ownerId}
          onValueChange={(value) => {
            setOwnerId(!value || value === "all" ? "" : value)
            resetPage()
          }}
        >
          <SelectTrigger
            className="w-[180px]"
            aria-label={t("list.filters.owner")}
          >
            <SelectValue placeholder={t("list.filters.owner")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.filters.allOwners")}</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={source === "" ? "all" : source}
          onValueChange={(value) => {
            setSource(!value || value === "all" ? "" : (value as LeadSource))
            resetPage()
          }}
        >
          <SelectTrigger
            className="w-[180px]"
            aria-label={t("list.filters.source")}
          >
            <SelectValue placeholder={t("list.filters.source")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.filters.allSources")}</SelectItem>
            {LEAD_SOURCES.map((value) => (
              <SelectItem key={value} value={value}>
                {getSourceLabel(value)}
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
            testId="lead-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="lead-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(lead) => onViewLead(lead.id)}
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
          <LeadMobileCard
            lead={row.original}
            copy={{
              companyLabel: t("table.company"),
              sourceLabel: t("table.source"),
              ownerLabel: t("table.owner"),
              createdLabel: t("table.created"),
              getStatusLabel,
              getSourceLabel: (value: LeadSource | null) =>
                value ? getSourceLabel(value) : "",
              getOwnerName,
              unknownOwner: t("table.unknownOwner"),
              formatDate,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              name: row.original.companyName ?? row.original.contactName,
            })}
            onClick={() => onViewLead(row.original.id)}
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

      {leadToEdit ? (
        <LeadDialog
          orgId={orgId}
          leadId={leadToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setLeadToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={leadToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", {
            name: leadToDelete?.companyName ?? leadToDelete?.contactName ?? "",
          })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
