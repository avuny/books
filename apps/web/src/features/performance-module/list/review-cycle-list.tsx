import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, Trash2, X } from "lucide-react"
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

import {
  canCloseReviewCycle,
  canDeleteReviewCycle,
  canEditReviewCycle,
} from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useDeleteReviewCycleMutation,
  usePerformanceAbilities,
  useReviewCycleListQuery,
} from "../performance-api.js"
import { REVIEW_CYCLE_STATUSES } from "../types.js"
import type {
  ReviewCycleDto,
  ReviewCycleScope,
  ReviewCycleStatus,
} from "../types.js"
import { CloseReviewCycleDialog, ReviewCycleButton } from "../forms/index.js"
import {
  createReviewCycleColumns,
  type ReviewCycleColumnsCopy,
} from "./review-cycle-columns.js"

const SCOPES: readonly ReviewCycleScope[] = ["all", ...REVIEW_CYCLE_STATUSES]

export type ReviewCycleListProps = {
  orgId: string
  /** The page decides how to show the cycle detail (in place, as a tab). */
  onViewCycle: (cycleId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: ReviewCycleScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ReviewCycleList({
  orgId,
  onViewCycle,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: ReviewCycleListProps) {
  const { t } = useTranslation("performance")

  /* state */
  const [scope, setScope] = useState<ReviewCycleScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [cycleToEdit, setCycleToEdit] = useState<ReviewCycleDto | null>(null)
  const [cycleToDelete, setCycleToDelete] = useState<ReviewCycleDto | null>(
    null,
  )
  const [cycleToClose, setCycleToClose] = useState<ReviewCycleDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { cycles, total, isLoading, isError, error, refetch } =
    useReviewCycleListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = usePerformanceAbilities(orgId)
  const { getReviewCycleStatusLabel, formatDate } = usePerformanceLabels()
  const deleteMutation = useDeleteReviewCycleMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && cycles.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, cycles.length, pagination.pageIndex])

  /* row actions: view → close → edit → delete */
  const getActions = useCallback(
    (cycle: ReviewCycleDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewCycle(cycle.id),
        },
      ]
      if (
        abilities.canCloseReviewCycle &&
        canCloseReviewCycle(cycle.status)
      ) {
        actions.push({
          id: "close",
          label: t("actions.close"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setCycleToClose(cycle),
        })
      }
      if (abilities.canUpdateReviewCycle && canEditReviewCycle(cycle.status)) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setCycleToEdit(cycle),
        })
      }
      if (
        abilities.canDeleteReviewCycle &&
        canDeleteReviewCycle(cycle.status)
      ) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setCycleToDelete(cycle),
        })
      }
      return actions
    },
    [
      t,
      onViewCycle,
      abilities.canCloseReviewCycle,
      abilities.canUpdateReviewCycle,
      abilities.canDeleteReviewCycle,
    ],
  )

  /* columns + table */
  const columnsCopy: ReviewCycleColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      period: t("table.period"),
      status: t("table.status"),
      reviews: t("list.reviews.title"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getReviewCycleStatusLabel,
      formatDate,
    }),
    [t, getReviewCycleStatusLabel, formatDate],
  )

  const columns = useMemo(
    () => createReviewCycleColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ReviewCycleDto>({
    data: cycles,
    columns,
    getRowId: (cycle) => cycle.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setCycleToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!cycleToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        cycleId: cycleToDelete.id,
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
          {title ?? t("list.reviewCycles.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.reviewCycles.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.reviewCycles.tabs.aria")}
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
              ? t("list.reviewCycles.tabs.all")
              : t(`list.reviewCycles.tabs.${item as ReviewCycleStatus}`),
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
            placeholder={t("list.reviewCycles.search.placeholder")}
            clearLabel={t("list.reviewCycles.search.clear")}
          />
        }
        actions={
          abilities.canCreateReviewCycle ? (
            <ReviewCycleButton orgId={orgId} />
          ) : null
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
            testId="review-cycle-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="review-cycle-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(cycle) => onViewCycle(cycle.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("reviewCycle.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("reviewCycle.empty.description")}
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

      {cycleToEdit ? (
        <ReviewCycleButton
          orgId={orgId}
          cycle={cycleToEdit}
          onDone={() => setCycleToEdit(null)}
          defaultOpen
        />
      ) : null}

      {cycleToClose ? (
        <CloseReviewCycleDialog
          orgId={orgId}
          cycleId={cycleToClose.id}
          open
          onOpenChange={(open) => {
            if (!open) setCycleToClose(null)
          }}
          onSuccess={() => setCycleToClose(null)}
        />
      ) : null}

      <ConfirmDialog
        open={cycleToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("reviewCycle.delete.title")}
        description={
          cycleToDelete
            ? t("reviewCycle.delete.description").replace(
                "{name}",
                cycleToDelete.name,
              )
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
