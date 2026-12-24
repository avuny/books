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
import { Input } from "@workspace/ui/components/input"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { getPositionDisplayName } from "../lib/org-structure-preview.js"
import { allowedOrgStructureActions } from "../lib/org-structure-transitions.js"
import { PositionButton, PositionDialog } from "../forms/index.js"
import {
  useDeletePositionMutation,
  useDepartmentNames,
  useGradeAbilities,
  useGradeNames,
  usePositionAbilities,
  usePositionListQuery,
} from "../org-structure-api.js"
import { useOrgStructureLabels } from "../lib/use-org-structure-labels.js"
import { ORG_STRUCTURE_STATUSES } from "../types.js"
import type { OrgStructureScope, PositionListItemDto } from "../types.js"
import {
  createPositionColumns,
  type PositionColumnsCopy,
} from "./position-columns.js"
import { PositionMobileCard } from "./position-mobile-card.js"
import { GradeList } from "./grade-list.js"

const SCOPES: readonly OrgStructureScope[] = ["all", ...ORG_STRUCTURE_STATUSES]

export type PositionListProps = {
  orgId: string
  /** The route decides how to navigate to the position page. */
  onViewPosition: (positionId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Grades live here as a tab (no route of their own), gated by the
// grade list permission.
export function PositionList({ orgId, onViewPosition }: PositionListProps) {
  const { t, i18n } = useTranslation("org-structure")

  /* state */
  const [tab, setTab] = useState<"positions" | "grades">("positions")
  const [scope, setScope] = useState<OrgStructureScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [departmentId, setDepartmentId] = useState("")
  const [gradeId, setGradeId] = useState("")
  const [positionToEdit, setPositionToEdit] =
    useState<PositionListItemDto | null>(null)
  const [positionToDelete, setPositionToDelete] =
    useState<PositionListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { positions, total, isLoading, isError, error, refetch } =
    usePositionListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      departmentId: departmentId.trim() || undefined,
      gradeId: gradeId.trim() || undefined,
    })
  const abilities = usePositionAbilities(orgId)
  const gradeAbilities = useGradeAbilities(orgId)
  const { getStatusLabel } = useOrgStructureLabels()
  const { getDepartmentName } = useDepartmentNames(orgId)
  const { getGradeName } = useGradeNames(orgId)
  const deleteMutation = useDeletePositionMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && positions.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, positions.length, pagination.pageIndex])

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

  const hasActiveFilters = departmentId !== "" || gradeId !== ""
  const clearFilters = useCallback(() => {
    setDepartmentId("")
    setGradeId("")
    resetPage()
  }, [resetPage])

  /* row actions: view → edit → delete (destructive, separated) */
  const getActions = useCallback(
    (position: PositionListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewPosition(position.id),
        },
      ]
      const allowed = allowedOrgStructureActions(position.status)
      if (abilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setPositionToEdit(position),
        })
      }
      if (abilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setPositionToDelete(position),
        })
      }
      return actions
    },
    [t, onViewPosition, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: PositionColumnsCopy = useMemo(
    () => ({
      title: t("position.table.title"),
      code: t("position.table.code"),
      department: t("position.table.department"),
      grade: t("position.table.grade"),
      headcount: t("position.table.headcount"),
      vacancy: t("position.table.vacancy"),
      status: t("position.table.status"),
      created: t("position.table.created"),
      actions: t("position.table.actions"),
      actionsFor: (name) => t("position.table.actionsFor", { name }),
      getStatusLabel,
      getDepartmentName,
      getGradeName,
      unknownDepartment: t("position.table.unknownDepartment"),
      unknownGrade: t("position.table.unknownGrade"),
      vacancyLabel: (vacancy, planned) =>
        t("position.table.vacancyLabel", { vacancy, planned }),
      vacancyExceededLabel: t("position.table.vacancyExceeded"),
      formatDate,
    }),
    [t, getStatusLabel, getDepartmentName, getGradeName, formatDate]
  )

  const columns = useMemo(
    () => createPositionColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<PositionListItemDto>({
    data: positions,
    columns,
    getRowId: (position) => position.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setPositionToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!positionToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        positionId: positionToDelete.id,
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
          {t("position.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("position.list.description")}
        </p>
      </div>

      {gradeAbilities.canList ? (
        <DataTableViewTabs
          ariaLabel={t("position.list.resourceTabs.aria")}
          value={tab}
          onValueChange={(value) => {
            if (value === "positions" || value === "grades") setTab(value)
          }}
          tabs={[
            {
              value: "positions",
              label: t("position.list.resourceTabs.positions"),
            },
            { value: "grades", label: t("position.list.resourceTabs.grades") },
          ]}
        />
      ) : null}

      {tab === "grades" ? (
        <GradeList orgId={orgId} />
      ) : (
        <>
          <DataTableViewTabs
            ariaLabel={t("position.list.tabs.aria")}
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
                  ? t("position.list.tabs.all")
                  : t(`position.list.tabs.${item}`),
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
                placeholder={t("position.list.search.placeholder")}
                clearLabel={t("position.list.search.clear")}
              />
            }
            actions={
              abilities.canCreate ? <PositionButton orgId={orgId} /> : null
            }
          />

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value)
                resetPage()
              }}
              placeholder={t("position.list.filters.departmentPlaceholder")}
              aria-label={t("position.list.filters.department")}
              className="w-[220px]"
            />
            <Input
              value={gradeId}
              onChange={(event) => {
                setGradeId(event.target.value)
                resetPage()
              }}
              placeholder={t("position.list.filters.gradePlaceholder")}
              aria-label={t("position.list.filters.grade")}
              className="w-[220px]"
            />
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
              >
                {t("position.list.filters.clear")}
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
                testId="position-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="position-list-stale-error"
                variant="banner"
              />
            }
            onRowClick={(position) => onViewPosition(position.id)}
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("position.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("position.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <PositionMobileCard
                position={row.original}
                copy={{
                  codeLabel: t("position.table.code"),
                  departmentLabel: t("position.table.department"),
                  gradeLabel: t("position.table.grade"),
                  headcountLabel: t("position.table.headcount"),
                  vacancyFieldLabel: t("position.table.vacancy"),
                  vacancyLabel: (vacancy, planned) =>
                    t("position.table.vacancyLabel", { vacancy, planned }),
                  vacancyExceededLabel: t("position.table.vacancyExceeded"),
                  createdLabel: t("position.table.created"),
                  getStatusLabel,
                  getDepartmentName,
                  getGradeName,
                  unknownDepartment: t("position.table.unknownDepartment"),
                  unknownGrade: t("position.table.unknownGrade"),
                  formatDate,
                }}
                actions={getActions(row.original)}
                actionsTriggerLabel={t("position.table.actionsFor", {
                  name: getPositionDisplayName(row.original),
                })}
                onClick={() => onViewPosition(row.original.id)}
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

          {positionToEdit ? (
            <PositionDialog
              orgId={orgId}
              positionId={positionToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setPositionToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={positionToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeDeleteDialog()
            }}
            title={t("position.delete.title")}
            description={
              deleteError ??
              t("position.delete.description", {
                name: positionToDelete
                  ? getPositionDisplayName(positionToDelete)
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
