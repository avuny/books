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
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { canDeleteGoal, canEditGoal } from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useCycleNames,
  useDeleteGoalMutation,
  useGoalListQuery,
  usePerformanceAbilities,
} from "../performance-api.js"
import { GOAL_STATUSES } from "../types.js"
import type { GoalDto, GoalScope, GoalStatus } from "../types.js"
import { GoalButton } from "../forms/index.js"
import {
  createGoalColumns,
  type GoalColumnsCopy,
} from "./goal-columns.js"

const SCOPES: readonly GoalScope[] = ["all", ...GOAL_STATUSES]

export type GoalListProps = {
  orgId: string
  /** The route decides how to navigate to the goal page. */
  onViewGoal: (goalId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: GoalScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function GoalList({
  orgId,
  onViewGoal,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: GoalListProps) {
  const { t } = useTranslation("performance")

  /* state */
  const [scope, setScope] = useState<GoalScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [goalToEdit, setGoalToEdit] = useState<GoalDto | null>(null)
  const [goalToDelete, setGoalToDelete] = useState<GoalDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { goals, total, isLoading, isError, error, refetch } =
    useGoalListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = usePerformanceAbilities(orgId)
  const { getGoalStatusLabel, formatDate } = usePerformanceLabels()
  const { getCycleName } = useCycleNames(orgId)
  const deleteMutation = useDeleteGoalMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && goals.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, goals.length, pagination.pageIndex])

  /* row actions: view → edit → delete */
  const getActions = useCallback(
    (goal: GoalDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewGoal(goal.id),
        },
      ]
      if (abilities.canUpdateGoal && canEditGoal(goal.status)) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setGoalToEdit(goal),
        })
      }
      if (abilities.canDeleteGoal && canDeleteGoal(goal.status)) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setGoalToDelete(goal),
        })
      }
      return actions
    },
    [t, onViewGoal, abilities.canUpdateGoal, abilities.canDeleteGoal],
  )

  /* columns + table */
  const columnsCopy: GoalColumnsCopy = useMemo(
    () => ({
      title: t("table.title"),
      employee: t("table.employee"),
      cycle: t("table.cycle"),
      weight: t("table.weight"),
      progress: t("table.progress"),
      due: t("table.due"),
      status: t("table.status"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getGoalStatusLabel,
      formatDate,
      getCycleName,
      unknownEmployee: t("table.unknownEmployee"),
      unknownCycle: t("table.unknownCycle"),
    }),
    [t, getGoalStatusLabel, formatDate, getCycleName],
  )

  const columns = useMemo(
    () => createGoalColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<GoalDto>({
    data: goals,
    columns,
    getRowId: (goal) => goal.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setGoalToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!goalToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        goalId: goalToDelete.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.goals.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.goals.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.goals.tabs.aria")}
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
              ? t("list.goals.tabs.all")
              : t(`list.goals.tabs.${item as GoalStatus}`),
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
            placeholder={t("list.goals.search.placeholder")}
            clearLabel={t("list.goals.search.clear")}
          />
        }
        actions={
          abilities.canCreateGoal ? <GoalButton orgId={orgId} /> : null
        }
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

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
            testId="goal-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="goal-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(goal) => onViewGoal(goal.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("goal.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("goal.empty.description")}
            </p>
          </div>
        }
      />
      <DataTablePagination
        {...paginationProps}
        copy={{
          navLabel: t("pagination.nav"),
          previous: t("pagination.previous"),
          next: t("pagination.next"),
          rowsPerPage: t("pagination.rowsPerPage"),
          summary: ({ from, to, total: count }) =>
            t("pagination.summary")
              .replace("{from}", String(from))
              .replace("{to}", String(to))
              .replace("{total}", String(count)),
          pageOf: (page, pageCount) =>
            t("pagination.pageOf")
              .replace("{page}", String(page))
              .replace("{pageCount}", String(pageCount)),
          pageLabel: (page) =>
            t("pagination.goTo").replace("{page}", String(page)),
        }}
      />

      {goalToEdit ? (
        <GoalButton
          orgId={orgId}
          goal={goalToEdit}
          onDone={() => setGoalToEdit(null)}
          defaultOpen
        />
      ) : null}

      <ConfirmDialog
        open={goalToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("goal.delete.title")}
        description={
          goalToDelete
            ? t("goal.delete.description").replace("{name}", goalToDelete.title)
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
