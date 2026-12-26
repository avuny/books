import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Check, Eye, Pencil, Send, X } from "lucide-react"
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

import { allowedLeaveRequestActions } from "../lib/leave-transitions.js"
import { formatLeaveDays } from "../lib/leave-days.js"
import { useLeaveLabels } from "../lib/use-leave-labels.js"
import {
  useCancelLeaveRequestMutation,
  useDecideLeaveRequestMutation,
  useSubmitLeaveRequestMutation,
  useEmployeeNames,
  useLeaveAbilities,
  useLeaveRequestListQuery,
  useLeaveTypeNames,
} from "../leave-api.js"
import { LEAVE_REQUEST_STATUSES } from "../types.js"
import type {
  LeaveRequestDto,
  LeaveRequestScope,
  LeaveRequestStatus,
} from "../types.js"
import {
  LeaveRequestButton,
  LeaveRequestDialog,
  RejectLeaveRequestDialog,
} from "../forms/index.js"
import {
  createLeaveRequestColumns,
  type LeaveRequestColumnsCopy,
} from "./leave-request-columns.js"
import { LeaveRequestMobileCard } from "./leave-request-mobile-card.js"

const SCOPES: readonly LeaveRequestScope[] = ["all", ...LEAVE_REQUEST_STATUSES]

export type LeaveRequestListProps = {
  orgId: string
  /** The route decides how to navigate to the request page. */
  onViewRequest: (leaveRequestId: string) => void
  /** Override the heading (the approvals inbox reuses this list). */
  title?: string
  description?: string
  /** Override the empty state (the approvals inbox reuses this list). */
  emptyTitle?: string
  emptyDescription?: string
  /** Status tab the list opens on. */
  initialScope?: LeaveRequestScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function LeaveRequestList({
  orgId,
  onViewRequest,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: LeaveRequestListProps) {
  const { t, i18n } = useTranslation("leave")

  /* state */
  const [scope, setScope] = useState<LeaveRequestScope>(initialScope)
  const [search, setSearch] = useState("")
  const [employeeId, setEmployeeId] = useState("")
  const [leaveTypeId, setLeaveTypeId] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [requestToEdit, setRequestToEdit] = useState<LeaveRequestDto | null>(
    null
  )
  const [requestToCancel, setRequestToCancel] =
    useState<LeaveRequestDto | null>(null)
  const [requestToSubmit, setRequestToSubmit] =
    useState<LeaveRequestDto | null>(null)
  const [requestToApprove, setRequestToApprove] =
    useState<LeaveRequestDto | null>(null)
  const [requestToReject, setRequestToReject] =
    useState<LeaveRequestDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { requests, total, isLoading, isError, error, refetch } =
    useLeaveRequestListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      employeeId: employeeId.trim() || undefined,
      leaveTypeId: leaveTypeId.trim() || undefined,
    })
  const abilities = useLeaveAbilities(orgId)
  const { getStatusLabel } = useLeaveLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getLeaveTypeName } = useLeaveTypeNames(orgId)
  const cancelMutation = useCancelLeaveRequestMutation(orgId)
  const decideMutation = useDecideLeaveRequestMutation(orgId)
  const submitMutation = useSubmitLeaveRequestMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && requests.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, requests.length, pagination.pageIndex])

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

  const formatDays = useCallback(
    (halfUnits: number) => formatLeaveDays(halfUnits, i18n.language),
    [i18n.language]
  )

  const hasActiveFilters = employeeId !== "" || leaveTypeId !== ""
  const clearFilters = useCallback(() => {
    setEmployeeId("")
    setLeaveTypeId("")
    resetPage()
  }, [resetPage])

  const describeRequest = useCallback(
    (request: LeaveRequestDto) =>
      getEmployeeName(request.employeeId) ?? request.employeeId,
    [getEmployeeName]
  )

  /* row actions: view → submit / edit → approve / reject → cancel (no delete: D-LVE-1) */
  const getActions = useCallback(
    (request: LeaveRequestDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewRequest(request.id),
        },
      ]
      const allowed = allowedLeaveRequestActions(request.status)
      if (
        (abilities.canCreateRequest || abilities.canUpdateRequest) &&
        allowed.canSubmit
      ) {
        actions.push({
          id: "submit",
          label: t("actions.submit"),
          icon: <Send className="size-4" aria-hidden />,
          onSelect: () => setRequestToSubmit(request),
        })
      }
      if (abilities.canUpdateRequest && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setRequestToEdit(request),
        })
      }
      if (abilities.canApproveRequest && allowed.canApprove) {
        actions.push({
          id: "approve",
          label: t("actions.approve"),
          icon: <Check className="size-4" aria-hidden />,
          onSelect: () => setRequestToApprove(request),
        })
        actions.push({
          id: "reject",
          label: t("actions.reject"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setRequestToReject(request),
        })
      }
      if (
        (abilities.canCreateRequest || abilities.canUpdateRequest) &&
        allowed.canCancel
      ) {
        actions.push({
          id: "cancel",
          label: t("actions.cancel"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setRequestToCancel(request),
        })
      }
      return actions
    },
    [
      t,
      onViewRequest,
      abilities.canCreateRequest,
      abilities.canUpdateRequest,
      abilities.canApproveRequest,
    ]
  )

  /* columns + table */
  const columnsCopy: LeaveRequestColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      type: t("table.type"),
      dates: t("table.dates"),
      days: t("table.days"),
      status: t("table.status"),
      decidedBy: t("table.decidedBy"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel,
      formatDate,
      formatDays,
      getEmployeeName,
      getLeaveTypeName,
      unknownEmployee: t("table.unknownEmployee"),
      unknownType: t("table.unknownType"),
    }),
    [
      t,
      getStatusLabel,
      formatDate,
      formatDays,
      getEmployeeName,
      getLeaveTypeName,
    ]
  )

  const columns = useMemo(
    () => createLeaveRequestColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<LeaveRequestDto>({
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
    setRequestToCancel(null)
    setRequestToApprove(null)
    setRequestToSubmit(null)
    setActionError(null)
  }

  const handleSubmit = async () => {
    if (!requestToSubmit) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({
        orgId,
        requestId: requestToSubmit.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!requestToCancel) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        requestId: requestToCancel.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleApprove = async () => {
    if (!requestToApprove) return
    setActionError(null)
    try {
      // Approve is a decision, not a separate endpoint.
      await decideMutation.mutateAsync({
        orgId,
        requestId: requestToApprove.id,
        data: { decision: "APPROVED" },
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const confirmRequest = requestToCancel ?? requestToApprove ?? requestToSubmit
  const confirmKind = requestToCancel
    ? "cancel"
    : requestToApprove
      ? "approve"
      : requestToSubmit
        ? "submit"
        : null
  const confirmPending =
    cancelMutation.isPending ||
    decideMutation.isPending ||
    submitMutation.isPending

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.tabs.aria")}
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
              ? t("list.tabs.all")
              : t(`list.tabs.${item as LeaveRequestStatus}`),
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
            placeholder={t("list.search.placeholder")}
            clearLabel={t("list.search.clear")}
          />
        }
        actions={
          abilities.canCreateRequest ? (
            <LeaveRequestButton orgId={orgId} />
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={employeeId}
          onChange={(event) => {
            setEmployeeId(event.target.value)
            resetPage()
          }}
          placeholder={t("list.filters.employeePlaceholder")}
          aria-label={t("list.filters.employee")}
          className="w-[220px]"
        />
        <Input
          value={leaveTypeId}
          onChange={(event) => {
            setLeaveTypeId(event.target.value)
            resetPage()
          }}
          placeholder={t("list.filters.typePlaceholder")}
          aria-label={t("list.filters.type")}
          className="w-[220px]"
        />
        {hasActiveFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
          >
            {t("list.filters.clear")}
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
            testId="leave-request-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="leave-request-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(request) => onViewRequest(request.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <LeaveRequestMobileCard
            request={row.original}
            copy={{
              typeLabel: t("table.type"),
              datesLabel: t("table.dates"),
              daysLabel: t("table.days"),
              decidedByLabel: t("table.decidedBy"),
              createdLabel: t("table.created"),
              getStatusLabel,
              formatDate,
              formatDays,
              getEmployeeName,
              getLeaveTypeName,
              unknownEmployee: t("table.unknownEmployee"),
              unknownType: t("table.unknownType"),
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor").replace(
              "{name}",
              describeRequest(row.original)
            )}
            onClick={() => onViewRequest(row.original.id)}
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
        }
      />

      {requestToEdit ? (
        <LeaveRequestDialog
          orgId={orgId}
          leaveRequestId={requestToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setRequestToEdit(null)
          }}
        />
      ) : null}

      {requestToReject ? (
        <RejectLeaveRequestDialog
          orgId={orgId}
          request={requestToReject}
          open
          onOpenChange={(open) => {
            if (!open) setRequestToReject(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmRequest !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={
          confirmKind === "cancel"
            ? t("cancel.title")
            : confirmKind === "submit"
              ? t("submit.title")
              : t("approve.title")
        }
        description={
          actionError ??
          (confirmKind === "cancel"
            ? t("cancel.description").replace(
                "{name}",
                confirmRequest ? describeRequest(confirmRequest) : ""
              )
            : confirmKind === "submit"
              ? t("submit.description").replace(
                  "{name}",
                  confirmRequest ? describeRequest(confirmRequest) : ""
                )
              : t("approve.description").replace(
                  "{name}",
                  confirmRequest ? describeRequest(confirmRequest) : ""
                ))
        }
        confirmLabel={
          confirmKind === "cancel"
            ? t("cancel.submitLabel")
            : confirmKind === "submit"
              ? t("submit.submitLabel")
              : t("approve.submitLabel")
        }
        cancelLabel={t("actions.cancel")}
        isLoading={confirmPending}
        onConfirm={
          confirmKind === "cancel"
            ? handleCancel
            : confirmKind === "submit"
              ? handleSubmit
              : handleApprove
        }
      />
    </div>
  )
}
