import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Trash2 } from "lucide-react"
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

import { canRespondFeedbackRequest } from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useDeleteFeedbackRequestMutation,
  useFeedbackRequestListQuery,
  usePerformanceAbilities,
} from "../performance-api.js"
import { FEEDBACK_REQUEST_STATUSES } from "../types.js"
import type {
  FeedbackRequestDto,
  FeedbackRequestScope,
  FeedbackRequestStatus,
} from "../types.js"
import { FeedbackRequestButton } from "../forms/index.js"
import {
  createFeedbackRequestColumns,
  type FeedbackRequestColumnsCopy,
} from "./feedback-request-columns.js"

const SCOPES: readonly FeedbackRequestScope[] = [
  "all",
  ...FEEDBACK_REQUEST_STATUSES,
]

export type FeedbackRequestListProps = {
  orgId: string
  reviewId: string
  title?: string
  description?: string
  headingLevel?: "h1" | "h2"
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: FeedbackRequestScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Feedback requests are nested rows under their review (D-PERF-1). The
// respond action is respondent-gated server-side (D-PERF-6): the UI
// offers it on every INVITED request and the server refuses
// non-respondents (HR_FEEDBACK_FORBIDDEN).
export function FeedbackRequestList({
  orgId,
  reviewId,
  title,
  description,
  headingLevel = "h1",
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: FeedbackRequestListProps) {
  const { t } = useTranslation("performance")
  const Heading = headingLevel

  /* state */
  const [scope, setScope] = useState<FeedbackRequestScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [requestToRespond, setRequestToRespond] =
    useState<FeedbackRequestDto | null>(null)
  const [requestToDelete, setRequestToDelete] =
    useState<FeedbackRequestDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { requests, total, isLoading, isError, error, refetch } =
    useFeedbackRequestListQuery(orgId, reviewId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
    })
  const abilities = usePerformanceAbilities(orgId)
  const { getFeedbackRequestStatusLabel, formatDateTime } =
    usePerformanceLabels()
  const deleteMutation = useDeleteFeedbackRequestMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && requests.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, requests.length, pagination.pageIndex])

  /* row actions: respond → delete */
  const getActions = useCallback(
    (request: FeedbackRequestDto): RowAction[] => {
      const actions: RowAction[] = []
      if (canRespondFeedbackRequest(request.status)) {
        actions.push({
          id: "respond",
          label: t("actions.respond"),
          onSelect: () => setRequestToRespond(request),
        })
      }
      if (abilities.canDeleteFeedbackRequest) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setRequestToDelete(request),
        })
      }
      return actions
    },
    [t, abilities.canDeleteFeedbackRequest]
  )

  /* columns + table */
  const columnsCopy: FeedbackRequestColumnsCopy = useMemo(
    () => ({
      respondent: t("table.respondent"),
      anonymous: t("fields.isAnonymous.label"),
      status: t("table.status"),
      submitted: t("feedbackRequest.details.submittedAt"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getFeedbackRequestStatusLabel,
      formatDateTime,
      unknownEmployee: t("table.unknownEmployee"),
    }),
    [t, getFeedbackRequestStatusLabel, formatDateTime]
  )

  const columns = useMemo(
    () => createFeedbackRequestColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<FeedbackRequestDto>({
    data: requests,
    columns,
    getRowId: (request) => request.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setRequestToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!requestToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        reviewId,
        requestId: requestToDelete.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Heading
          className={
            headingLevel === "h2"
              ? "text-base font-semibold text-foreground"
              : "text-xl font-semibold text-foreground"
          }
        >
          {title ?? t("list.feedbackRequests.title")}
        </Heading>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.feedbackRequests.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.feedbackRequests.tabs.aria")}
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
              ? t("list.feedbackRequests.tabs.all")
              : t(
                  `list.feedbackRequests.tabs.${item as FeedbackRequestStatus}`
                ),
        }))}
      />

      <DataTableToolbar
        actions={
          abilities.canCreateFeedbackRequest ? (
            <FeedbackRequestButton orgId={orgId} reviewId={reviewId} />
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
            testId="feedback-request-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="feedback-request-list-stale-error"
            variant="banner"
          />
        }
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("feedbackRequest.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("feedbackRequest.empty.description")}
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

      {requestToRespond ? (
        <FeedbackRequestButton
          orgId={orgId}
          reviewId={reviewId}
          request={requestToRespond}
          onDone={() => setRequestToRespond(null)}
          defaultOpen
        />
      ) : null}

      <ConfirmDialog
        open={requestToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("feedbackRequest.delete.title")}
        description={t("feedbackRequest.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
