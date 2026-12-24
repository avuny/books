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
import { GradeButton, GradeDialog } from "../forms/index.js"
import {
  useGradeAbilities,
  useGradeListQuery,
  useDeleteGradeMutation,
} from "../org-structure-api.js"
import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import { ORG_STRUCTURE_STATUSES } from "../types.js"
import type { GradeListItemDto, OrgStructureScope } from "../types.js"
import { createGradeColumns, type GradeColumnsCopy } from "./grade-columns.js"
import { GradeMobileCard } from "./grade-mobile-card.js"

const SCOPES: readonly OrgStructureScope[] = ["all", ...ORG_STRUCTURE_STATUSES]

export type GradeListProps = {
  orgId: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Rendered as a tab inside the Positions screen; it has no route of its
// own. The salary band is never shown here (sensitive; detail only).
export function GradeList({ orgId }: GradeListProps) {
  const { t, i18n } = useTranslation("org-structure")

  /* state */
  const [scope, setScope] = useState<OrgStructureScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [gradeToEdit, setGradeToEdit] = useState<GradeListItemDto | null>(null)
  const [gradeToDelete, setGradeToDelete] = useState<GradeListItemDto | null>(
    null
  )
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { grades, total, isLoading, isError, error, refetch } =
    useGradeListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useGradeAbilities(orgId)
  const { getStatusLabel } = useOrgStructureLabels()
  const deleteMutation = useDeleteGradeMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && grades.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, grades.length, pagination.pageIndex])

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
    (grade: GradeListItemDto): RowAction[] => {
      const actions: RowAction[] = []
      const allowed = allowedOrgStructureActions(grade.status)
      if (abilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setGradeToEdit(grade),
        })
      }
      if (abilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setGradeToDelete(grade),
        })
      }
      return actions
    },
    [t, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: GradeColumnsCopy = useMemo(
    () => ({
      name: t("grade.table.name"),
      code: t("grade.table.code"),
      rank: t("grade.table.rank"),
      status: t("grade.table.status"),
      created: t("grade.table.created"),
      actions: t("grade.table.actions"),
      actionsFor: (name) => t("grade.table.actionsFor", { name }),
      getStatusLabel,
      formatDate,
    }),
    [t, getStatusLabel, formatDate]
  )

  const columns = useMemo(
    () => createGradeColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<GradeListItemDto>({
    data: grades,
    columns,
    getRowId: (grade) => grade.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setGradeToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!gradeToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        gradeId: gradeToDelete.id,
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
          {t("grade.list.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("grade.list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("grade.list.tabs.aria")}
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
              ? t("grade.list.tabs.all")
              : t(`grade.list.tabs.${item}`),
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
            placeholder={t("grade.list.search.placeholder")}
            clearLabel={t("grade.list.search.clear")}
          />
        }
        actions={abilities.canCreate ? <GradeButton orgId={orgId} /> : null}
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
            testId="grade-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="grade-list-stale-error"
            variant="banner"
          />
        }
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("grade.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("grade.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <GradeMobileCard
            grade={row.original}
            copy={{
              codeLabel: t("grade.table.code"),
              rankLabel: t("grade.table.rank"),
              createdLabel: t("grade.table.created"),
              getStatusLabel,
              formatDate,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("grade.table.actionsFor", {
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

      {gradeToEdit ? (
        <GradeDialog
          orgId={orgId}
          gradeId={gradeToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setGradeToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={gradeToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("grade.delete.title")}
        description={
          deleteError ??
          t("grade.delete.description", {
            name: gradeToDelete ? getOrgDisplayName(gradeToDelete) : "",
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
