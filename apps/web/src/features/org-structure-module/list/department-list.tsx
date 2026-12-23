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
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { allowedOrgStructureActions } from "../lib/org-structure-transitions.js"
import { DepartmentButton, DepartmentDialog } from "../forms/index.js"
import {
  useBranchAbilities,
  useDepartmentAbilities,
  useDepartmentListQuery,
  useDepartmentNames,
  useDeleteDepartmentMutation,
  useEmployeeNames,
} from "../org-structure-api.js"
import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import { ORG_STRUCTURE_STATUSES } from "../types.js"
import type { DepartmentListItemDto, OrgStructureScope } from "../types.js"
import {
  createDepartmentColumns,
  type DepartmentColumnsCopy,
} from "./department-columns.js"
import { DepartmentMobileCard } from "./department-mobile-card.js"
import { DepartmentTreeView } from "./department-tree-view.js"
import { BranchList } from "./branch-list.js"

const SCOPES: readonly OrgStructureScope[] = ["all", ...ORG_STRUCTURE_STATUSES]
const TREE_PAGE_SIZE = 100

export type DepartmentListProps = {
  orgId: string
  /** The route decides how to navigate to the department page. */
  onViewDepartment: (departmentId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Branches live here as a tab (no route of their own), gated by the
// branch list permission.
export function DepartmentList({
  orgId,
  onViewDepartment,
}: DepartmentListProps) {
  const { t, i18n } = useTranslation("org-structure")

  /* state */
  const [tab, setTab] = useState<"departments" | "branches">("departments")
  const [view, setView] = useState<"table" | "tree">("table")
  const [scope, setScope] = useState<OrgStructureScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [departmentToEdit, setDepartmentToEdit] =
    useState<DepartmentListItemDto | null>(null)
  const [departmentToDelete, setDepartmentToDelete] =
    useState<DepartmentListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { departments, total, isLoading, isError, error, refetch } =
    useDepartmentListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  // The tree needs the whole (filtered) list, not one page.
  const treeQuery = useDepartmentListQuery(orgId, {
    page: 1,
    pageSize: TREE_PAGE_SIZE,
    scope,
    search,
  })
  const abilities = useDepartmentAbilities(orgId)
  const branchAbilities = useBranchAbilities(orgId)
  const { getStatusLabel } = useOrgStructureLabels()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getEmployeeName } = useEmployeeNames(orgId)
  const deleteMutation = useDeleteDepartmentMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && departments.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, departments.length, pagination.pageIndex])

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

  /* row actions: view → edit → delete (destructive, separated) */
  const getActions = useCallback(
    (department: DepartmentListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewDepartment(department.id),
        },
      ]
      const allowed = allowedOrgStructureActions(department.status)
      if (abilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setDepartmentToEdit(department),
        })
      }
      if (abilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setDepartmentToDelete(department),
        })
      }
      return actions
    },
    [t, onViewDepartment, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: DepartmentColumnsCopy = useMemo(
    () => ({
      name: t("department.table.name"),
      code: t("department.table.code"),
      parent: t("department.table.parent"),
      head: t("department.table.head"),
      status: t("department.table.status"),
      created: t("department.table.created"),
      actions: t("department.table.actions"),
      actionsFor: (name) => t("department.table.actionsFor", { name }),
      getStatusLabel,
      getParentName: getDepartmentName,
      getHeadName: getEmployeeName,
      unknownParent: t("department.table.unknownParent"),
      unknownHead: t("department.table.unknownHead"),
      formatDate,
    }),
    [t, getStatusLabel, getDepartmentName, getEmployeeName, formatDate]
  )

  const columns = useMemo(
    () =>
      createDepartmentColumns({
        copy: columnsCopy,
        getActions,
        locale: i18n.language,
      }),
    [columnsCopy, getActions, i18n.language]
  )

  const table = useDataTable<DepartmentListItemDto>({
    data: departments,
    columns,
    getRowId: (department) => department.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setDepartmentToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!departmentToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        departmentId: departmentToDelete.id,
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
          {t("department.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("department.list.description")}
        </p>
      </div>

      {branchAbilities.canList ? (
        <DataTableViewTabs
          ariaLabel={t("department.list.resourceTabs.aria")}
          value={tab}
          onValueChange={(value) => {
            if (value === "departments" || value === "branches") setTab(value)
          }}
          tabs={[
            {
              value: "departments",
              label: t("department.list.resourceTabs.departments"),
            },
            {
              value: "branches",
              label: t("department.list.resourceTabs.branches"),
            },
          ]}
        />
      ) : null}

      {tab === "branches" ? (
        <BranchList orgId={orgId} />
      ) : (
        <>
          <DataTableViewTabs
            ariaLabel={t("department.list.tabs.aria")}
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
                  ? t("department.list.tabs.all")
                  : t(`department.list.tabs.${item}`),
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
                placeholder={t("department.list.search.placeholder")}
                clearLabel={t("department.list.search.clear")}
              />
            }
            actions={
              <>
                <div
                  role="group"
                  aria-label={t("department.list.viewToggle.aria")}
                  className="flex gap-1"
                >
                  <Button
                    type="button"
                    variant={view === "table" ? "secondary" : "ghost"}
                    size="sm"
                    aria-pressed={view === "table"}
                    onClick={() => setView("table")}
                  >
                    {t("department.list.viewToggle.table")}
                  </Button>
                  <Button
                    type="button"
                    variant={view === "tree" ? "secondary" : "ghost"}
                    size="sm"
                    aria-pressed={view === "tree"}
                    onClick={() => setView("tree")}
                  >
                    {t("department.list.viewToggle.tree")}
                  </Button>
                </div>
                {abilities.canCreate ? (
                  <DepartmentButton orgId={orgId} />
                ) : null}
              </>
            }
          />

          {view === "tree" ? (
            <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
              {treeQuery.isLoading ? (
                <p className="text-sm text-muted-foreground" aria-busy="true">
                  {t("department.list.tree.loading")}
                </p>
              ) : treeQuery.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  {parseApiError(treeQuery.error).message}
                </p>
              ) : (
                <>
                  <DepartmentTreeView
                    departments={treeQuery.departments}
                    locale={i18n.language}
                    copy={{
                      treeLabel: t("department.list.tree.label"),
                      expandLabel: (label) =>
                        t("orgChart.tree.expand", { name: label }),
                      collapseLabel: (label) =>
                        t("orgChart.tree.collapse", { name: label }),
                      expandAllLabel: t("orgChart.tree.expandAll"),
                      collapseAllLabel: t("orgChart.tree.collapseAll"),
                      leafLabel: (label) =>
                        t("orgChart.tree.leaf", { name: label }),
                    }}
                    emptyLabel={t("department.empty.title")}
                  />
                  {treeQuery.total > TREE_PAGE_SIZE ? (
                    <p className="mt-4 text-sm text-muted-foreground">
                      {t("department.list.tree.truncated", {
                        total: treeQuery.total,
                        shown: TREE_PAGE_SIZE,
                      })}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : (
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
                  testId="department-list-error"
                />
              }
              staleErrorState={
                // The same failure after a successful load: the rows stay, and this strip says
                // they may be stale with the retry that clears it (#1282, #1295).
                <ApiErrorState
                  error={error}
                  onRetry={() => refetch()}
                  testId="department-list-stale-error"
                  variant="banner"
                />
              }
              onRowClick={(department) => onViewDepartment(department.id)}
              emptyState={
                <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                  <p className="text-sm font-medium text-foreground">
                    {t("department.empty.title")}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("department.empty.description")}
                  </p>
                </div>
              }
              renderMobileCard={(row) => (
                <DepartmentMobileCard
                  locale={i18n.language}
                  department={row.original}
                  copy={{
                    codeLabel: t("department.table.code"),
                    parentLabel: t("department.table.parent"),
                    headLabel: t("department.table.head"),
                    createdLabel: t("department.table.created"),
                    getStatusLabel,
                    getParentName: getDepartmentName,
                    getHeadName: getEmployeeName,
                    unknownParent: t("department.table.unknownParent"),
                    unknownHead: t("department.table.unknownHead"),
                    formatDate,
                  }}
                  actions={getActions(row.original)}
                  actionsTriggerLabel={t("department.table.actionsFor", {
                    name: getOrgDisplayName(row.original),
                  })}
                  onClick={() => onViewDepartment(row.original.id)}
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
          )}

          {departmentToEdit ? (
            <DepartmentDialog
              orgId={orgId}
              departmentId={departmentToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setDepartmentToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={departmentToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeDeleteDialog()
            }}
            title={t("department.delete.title")}
            description={
              deleteError ??
              t("department.delete.description", {
                name: departmentToDelete
                  ? getOrgDisplayName(departmentToDelete)
                  : "",
              })
            }
            confirmLabel={t("actions.delete")}
            cancelLabel={t("actions.cancel")}
            isLoading={deleteMutation.isPending}
            onConfirm={handleDelete}
          />
        </>
      )}
    </div>
  )
}
