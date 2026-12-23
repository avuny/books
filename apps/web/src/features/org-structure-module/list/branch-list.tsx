import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Pencil, Trash2 } from "lucide-react"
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
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { allowedOrgStructureActions } from "../lib/org-structure-transitions.js"
import { BranchButton, BranchDialog } from "../forms/index.js"
import {
  useBranchAbilities,
  useBranchListQuery,
  useDeleteBranchMutation,
} from "../org-structure-api.js"
import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import { ORG_STRUCTURE_STATUSES } from "../types.js"
import type { BranchListItemDto, OrgStructureScope } from "../types.js"
import {
  createBranchColumns,
  type BranchColumnsCopy,
} from "./branch-columns.js"
import { BranchMobileCard } from "./branch-mobile-card.js"

const SCOPES: readonly OrgStructureScope[] = ["all", ...ORG_STRUCTURE_STATUSES]

export type BranchListProps = {
  orgId: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Rendered as a tab inside the Departments screen; it has no route of its own.
export function BranchList({ orgId }: BranchListProps) {
  const { t, i18n } = useTranslation("org-structure")

  /* state */
  const [scope, setScope] = useState<OrgStructureScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [branchToEdit, setBranchToEdit] = useState<BranchListItemDto | null>(
    null
  )
  const [branchToDelete, setBranchToDelete] =
    useState<BranchListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { branches, total, isLoading, isError, error, refetch } =
    useBranchListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useBranchAbilities(orgId)
  const { getStatusLabel } = useOrgStructureLabels()
  const deleteMutation = useDeleteBranchMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && branches.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, branches.length, pagination.pageIndex])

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

  /* row actions: edit → delete (destructive, separated) */
  const getActions = useCallback(
    (branch: BranchListItemDto): RowAction[] => {
      const actions: RowAction[] = []
      const allowed = allowedOrgStructureActions(branch.status)
      if (abilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setBranchToEdit(branch),
        })
      }
      if (abilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setBranchToDelete(branch),
        })
      }
      return actions
    },
    [t, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: BranchColumnsCopy = useMemo(
    () => ({
      name: t("branch.table.name"),
      code: t("branch.table.code"),
      address: t("branch.table.address"),
      status: t("branch.table.status"),
      created: t("branch.table.created"),
      actions: t("branch.table.actions"),
      actionsFor: (name) => t("branch.table.actionsFor", { name }),
      getStatusLabel,
      formatDate,
    }),
    [t, getStatusLabel, formatDate]
  )

  const columns = useMemo(
    () => createBranchColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<BranchListItemDto>({
    data: branches,
    columns,
    getRowId: (branch) => branch.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setBranchToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!branchToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        branchId: branchToDelete.id,
      })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-foreground">
          {t("branch.list.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("branch.list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("branch.list.tabs.aria")}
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
              ? t("branch.list.tabs.all")
              : t(`branch.list.tabs.${item}`),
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
            placeholder={t("branch.list.search.placeholder")}
            clearLabel={t("branch.list.search.clear")}
          />
        }
        actions={abilities.canCreate ? <BranchButton orgId={orgId} /> : null}
      />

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
            testId="branch-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="branch-list-stale-error"
            variant="banner"
          />
        }
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("branch.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("branch.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <BranchMobileCard
            branch={row.original}
            copy={{
              codeLabel: t("branch.table.code"),
              addressLabel: t("branch.table.address"),
              createdLabel: t("branch.table.created"),
              getStatusLabel,
              formatDate,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("branch.table.actionsFor", {
              name: getOrgDisplayName(row.original),
            })}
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

      {branchToEdit ? (
        <BranchDialog
          orgId={orgId}
          branchId={branchToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setBranchToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={branchToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("branch.delete.title")}
        description={
          deleteError ??
          t("branch.delete.description", {
            name: branchToDelete ? getOrgDisplayName(branchToDelete) : "",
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
