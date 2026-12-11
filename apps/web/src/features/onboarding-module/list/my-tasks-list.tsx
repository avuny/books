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
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  canCompleteChecklistInstanceItem,
  canReopenChecklistInstanceItem,
  canSkipChecklistInstanceItem,
} from "../lib/onboarding-transitions.js"
import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useMyChecklistTasksQuery,
  useOnboardingAbilities,
} from "../onboarding-api.js"
import { CHECKLIST_INSTANCE_ITEM_STATUSES } from "../types.js"
import type {
  ChecklistInstanceItemStatus,
  MyChecklistTaskDto,
  MyChecklistTaskScope,
} from "../types.js"
import {
  CompleteChecklistInstanceItemDialog,
  ReopenChecklistInstanceItemDialog,
  SkipChecklistInstanceItemDialog,
} from "../forms/index.js"
import {
  createMyChecklistTaskColumns,
  type MyChecklistTaskColumnsCopy,
} from "./my-tasks-columns.js"

const SCOPES: readonly MyChecklistTaskScope[] = [
  "all",
  ...CHECKLIST_INSTANCE_ITEM_STATUSES,
]

export type MyTasksListProps = {
  orgId: string
  /** The route decides how to navigate to the checklist page. */
  onViewInstance: (checklistInstanceId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: MyChecklistTaskScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function MyTasksList({
  orgId,
  onViewInstance,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: MyTasksListProps) {
  const { t } = useTranslation("onboarding")

  /* state */
  const [scope, setScope] = useState<MyChecklistTaskScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [taskToComplete, setTaskToComplete] =
    useState<MyChecklistTaskDto | null>(null)
  const [taskToSkip, setTaskToSkip] = useState<MyChecklistTaskDto | null>(null)
  const [taskToReopen, setTaskToReopen] = useState<MyChecklistTaskDto | null>(
    null,
  )

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { tasks, total, isLoading, isError, error, refetch } = useMyChecklistTasksQuery(
    orgId,
    {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
    },
  )
  const abilities = useOnboardingAbilities(orgId)
  const {
    getChecklistInstanceItemStatusLabel,
    getChecklistItemOwnerRoleLabel,
    formatDate,
  } = useOnboardingLabels()

  useEffect(() => {
    if (!isLoading && tasks.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, tasks.length, pagination.pageIndex])

  /* row actions: view → complete → skip → reopen */
  const getActions = useCallback(
    (task: MyChecklistTaskDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewInstance(task.instanceId),
        },
      ]
      if (
        abilities.canCompleteItem &&
        canCompleteChecklistInstanceItem(task.status)
      ) {
        actions.push({
          id: "complete",
          label: t("actions.completeItem"),
          onSelect: () => setTaskToComplete(task),
        })
      }
      if (
        abilities.canSkipItem &&
        canSkipChecklistInstanceItem(task.status)
      ) {
        actions.push({
          id: "skip",
          label: t("actions.skip"),
          onSelect: () => setTaskToSkip(task),
        })
      }
      if (
        abilities.canReopenItem &&
        canReopenChecklistInstanceItem(task.status)
      ) {
        actions.push({
          id: "reopen",
          label: t("actions.reopen"),
          onSelect: () => setTaskToReopen(task),
        })
      }
      return actions
    },
    [
      t,
      onViewInstance,
      abilities.canCompleteItem,
      abilities.canSkipItem,
      abilities.canReopenItem,
    ],
  )

  /* columns + table */
  const columnsCopy: MyChecklistTaskColumnsCopy = useMemo(
    () => ({
      title: t("table.title"),
      owner: t("table.owner"),
      due: t("table.due"),
      status: t("table.status"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getChecklistInstanceItemStatusLabel,
      getOwnerRoleLabel: getChecklistItemOwnerRoleLabel,
      formatDate,
    }),
    [t, getChecklistInstanceItemStatusLabel, getChecklistItemOwnerRoleLabel, formatDate],
  )

  const columns = useMemo(
    () => createMyChecklistTaskColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<MyChecklistTaskDto>({
    data: tasks,
    columns,
    getRowId: (task) => task.id,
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
          {title ?? t("list.myTasks.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.myTasks.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.checklistInstances.tabs.aria")}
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
              ? t("list.checklistInstances.tabs.all")
              : getChecklistInstanceItemStatusLabel(
                  item as ChecklistInstanceItemStatus,
                ),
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
            testId="my-tasks-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="my-tasks-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(task) => onViewInstance(task.instanceId)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("myTasks.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("myTasks.empty.description")}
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

      {taskToComplete ? (
        <CompleteChecklistInstanceItemDialog
          orgId={orgId}
          instanceId={taskToComplete.instanceId}
          item={{
            id: taskToComplete.id,
            status: taskToComplete.status,
          }}
          open
          onOpenChange={(open) => {
            if (!open) setTaskToComplete(null)
          }}
        />
      ) : null}
      {taskToSkip ? (
        <SkipChecklistInstanceItemDialog
          orgId={orgId}
          instanceId={taskToSkip.instanceId}
          item={{
            id: taskToSkip.id,
            status: taskToSkip.status,
          }}
          open
          onOpenChange={(open) => {
            if (!open) setTaskToSkip(null)
          }}
        />
      ) : null}
      {taskToReopen ? (
        <ReopenChecklistInstanceItemDialog
          orgId={orgId}
          instanceId={taskToReopen.instanceId}
          itemId={taskToReopen.id}
          open
          onOpenChange={(open) => {
            if (!open) setTaskToReopen(null)
          }}
        />
      ) : null}
    </div>
  )
}
