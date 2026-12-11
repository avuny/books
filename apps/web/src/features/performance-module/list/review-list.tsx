import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, Trash2, X } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  canCloseReview,
  canDeleteReview,
  canEditReview,
} from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useCycleNames,
  useDeleteReviewMutation,
  usePerformanceAbilities,
  useReviewListQuery,
} from "../performance-api.js"
import { REVIEW_STATUSES } from "../types.js"
import type { ReviewDto, ReviewScope, ReviewStatus } from "../types.js"
import { CloseReviewDialog, ReviewButton } from "../forms/index.js"
import {
  createReviewColumns,
  type ReviewColumnsCopy,
} from "./review-columns.js"

const SCOPES: readonly ReviewScope[] = ["all", ...REVIEW_STATUSES]

export type ReviewListProps = {
  orgId: string
  /** The route decides how to navigate to the review page. */
  onViewReview: (reviewId: string) => void
  /** When set, the list shows only this cycle's reviews. */
  cycleId?: string
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: ReviewScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ReviewList({
  orgId,
  onViewReview,
  cycleId,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: ReviewListProps) {
  const { t } = useTranslation("performance")

  /* state */
  const [scope, setScope] = useState<ReviewScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [reviewToEdit, setReviewToEdit] = useState<ReviewDto | null>(null)
  const [reviewToDelete, setReviewToDelete] = useState<ReviewDto | null>(null)
  const [reviewToClose, setReviewToClose] = useState<ReviewDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { reviews, total, isLoading, isError, error, refetch } =
    useReviewListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      cycleId,
    })
  const abilities = usePerformanceAbilities(orgId)
  const { getReviewStatusLabel, formatDate } = usePerformanceLabels()
  const { getCycleName } = useCycleNames(orgId)
  const deleteMutation = useDeleteReviewMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && reviews.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, reviews.length, pagination.pageIndex])

  /* row actions: view → close → edit → delete */
  const getActions = useCallback(
    (review: ReviewDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewReview(review.id),
        },
      ]
      if (abilities.canCloseReview && canCloseReview(review.status)) {
        actions.push({
          id: "close",
          label: t("actions.close"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setReviewToClose(review),
        })
      }
      if (abilities.canUpdateReview && canEditReview(review.status)) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setReviewToEdit(review),
        })
      }
      if (abilities.canDeleteReview && canDeleteReview(review.status)) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setReviewToDelete(review),
        })
      }
      return actions
    },
    [
      t,
      onViewReview,
      abilities.canCloseReview,
      abilities.canUpdateReview,
      abilities.canDeleteReview,
    ],
  )

  /* columns + table */
  const columnsCopy: ReviewColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      cycle: t("table.cycle"),
      status: t("table.status"),
      rating: t("table.rating"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getReviewStatusLabel,
      formatDate,
      getCycleName,
      unknownEmployee: t("table.unknownEmployee"),
      unknownCycle: t("table.unknownCycle"),
    }),
    [t, getReviewStatusLabel, formatDate, getCycleName],
  )

  const columns = useMemo(
    () => createReviewColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ReviewDto>({
    data: reviews,
    columns,
    getRowId: (review) => review.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setReviewToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!reviewToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        reviewId: reviewToDelete.id,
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
          {title ?? t("list.reviews.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.reviews.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.reviews.tabs.aria")}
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
              ? t("list.reviews.tabs.all")
              : t(`list.reviews.tabs.${item as ReviewStatus}`),
        }))}
      />

      <DataTableToolbar
        actions={
          abilities.canCreateReview ? (
            <ReviewButton orgId={orgId} cycleId={cycleId} />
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
            testId="review-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="review-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(review) => onViewReview(review.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("review.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("review.empty.description")}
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

      {reviewToEdit ? (
        <ReviewButton
          orgId={orgId}
          review={reviewToEdit}
          onDone={() => setReviewToEdit(null)}
          defaultOpen
        />
      ) : null}

      {reviewToClose ? (
        <CloseReviewDialog
          orgId={orgId}
          reviewId={reviewToClose.id}
          open
          onOpenChange={(open) => {
            if (!open) setReviewToClose(null)
          }}
          onSuccess={() => setReviewToClose(null)}
        />
      ) : null}

      <ConfirmDialog
        open={reviewToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("review.delete.title")}
        description={t("review.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
