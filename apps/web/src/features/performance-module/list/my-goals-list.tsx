import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  DataTable,
  DataTablePagination,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { ApiErrorState } from "@/components/query-error-state"

import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useCycleNames,
  useMyGoalsQuery,
} from "../performance-api.js"
import { GOAL_STATUSES } from "../types.js"
import type { GoalDto, GoalStatus, MyGoalScope } from "../types.js"
import {
  createMyGoalsColumns,
  type MyGoalsColumnsCopy,
} from "./my-goals-columns.js"

const SCOPES: readonly MyGoalScope[] = ["all", ...GOAL_STATUSES]

export type MyGoalsListProps = {
  orgId: string
  /** The route decides how to navigate to the goal page. */
  onViewGoal: (goalId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: MyGoalScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// "My goals" is a tab on the Goals page (SPEC §7), not a route — the
// onboarding my-tasks precedent.
export function MyGoalsList({
  orgId,
  onViewGoal,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: MyGoalsListProps) {
  const { t } = useTranslation("performance")

  /* state */
  const [scope, setScope] = useState<MyGoalScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { goals, total, isLoading, isError, error, refetch } =
    useMyGoalsQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
    })
  const { getGoalStatusLabel, formatDate } = usePerformanceLabels()
  const { getCycleName } = useCycleNames(orgId)

  useEffect(() => {
    if (!isLoading && goals.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, goals.length, pagination.pageIndex])

  /* row actions: view only — my goals are read here; edits happen on the goal page. */
  const getActions = useCallback(
    (goal: GoalDto): RowAction[] => [
      {
        id: "view",
        label: t("actions.view"),
        icon: <Eye className="size-4" aria-hidden />,
        onSelect: () => onViewGoal(goal.id),
      },
    ],
    [t, onViewGoal],
  )

  /* columns + table */
  const columnsCopy: MyGoalsColumnsCopy = useMemo(
    () => ({
      title: t("table.title"),
      cycle: t("table.cycle"),
      weight: t("table.weight"),
      progress: t("table.progress"),
      due: t("table.due"),
      status: t("table.status"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getGoalStatusLabel,
      formatDate,
      getCycleName,
      unknownCycle: t("table.unknownCycle"),
    }),
    [t, getGoalStatusLabel, formatDate, getCycleName],
  )

  const columns = useMemo(
    () => createMyGoalsColumns({ copy: columnsCopy, getActions }),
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

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.myGoals.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.myGoals.description")}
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
              : getGoalStatusLabel(item as GoalStatus),
        }))}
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
            testId="my-goals-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="my-goals-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(goal) => onViewGoal(goal.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("myGoals.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("myGoals.empty.description")}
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
    </div>
  )
}
