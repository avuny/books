
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Ban, Pencil, Trash2, UserPlus } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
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
  canCancelSession,
  canDeleteSession,
  canEditSession,
  canEnrollInSession,
} from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import {
  useDeleteTrainingSessionMutation,
  useTrainingAbilities,
  useTrainingSessionListQuery,
} from "../training-api.js"
import { TRAINING_SESSION_STATUSES } from "../types.js"
import type {
  TrainingSessionDto,
  TrainingSessionScope,
  TrainingSessionStatus,
} from "../types.js"
import {
  CancelSessionDialog,
  EnrollmentButton,
  SessionButton,
  TrainingConfirmDialog,
} from "../forms/index.js"
import {
  createSessionColumns,
  type SessionColumnsCopy,
} from "./session-columns.js"

const SCOPES: readonly TrainingSessionScope[] = [
  "all",
  ...TRAINING_SESSION_STATUSES,
]

export type SessionListProps = {
  orgId: string
  /** Restrict to one course (course details page). */
  courseId?: string
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: TrainingSessionScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function SessionList({
  orgId,
  courseId,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: SessionListProps) {
  const { t } = useTranslation("training")

  /* state */
  const [scope, setScope] = useState<TrainingSessionScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [sessionToEdit, setSessionToEdit] =
    useState<TrainingSessionDto | null>(null)
  const [sessionToCancel, setSessionToCancel] =
    useState<TrainingSessionDto | null>(null)
  const [sessionToDelete, setSessionToDelete] =
    useState<TrainingSessionDto | null>(null)
  const [sessionToEnroll, setSessionToEnroll] =
    useState<TrainingSessionDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { sessions, total, isLoading, isError, error, refetch } =
    useTrainingSessionListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      courseId,
    })
  const abilities = useTrainingAbilities(orgId)
  const { getSessionStatusLabel, pickName, formatDate, formatDateTime } =
    useTrainingLabels()
  const deleteMutation = useDeleteTrainingSessionMutation(orgId)

  const getCourseName = useCallback(
    (session: TrainingSessionDto) =>
      pickName(session.courseNameEn, session.courseNameAr),
    [pickName],
  )
  const getSessionName = useCallback(
    (session: TrainingSessionDto) =>
      pickName(session.titleEn, session.titleAr) ??
      getCourseName(session) ??
      t("table.unknownCourse"),
    [pickName, getCourseName, t],
  )

  useEffect(() => {
    if (!isLoading && sessions.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, sessions.length, pagination.pageIndex])

  /* row actions: enroll -> edit -> cancel -> delete */
  const getActions = useCallback(
    (session: TrainingSessionDto): RowAction[] => {
      const actions: RowAction[] = []
      if (
        abilities.canCreateEnrollment &&
        canEnrollInSession(session.status)
      ) {
        actions.push({
          id: "enroll",
          label: t("actions.enroll"),
          icon: <UserPlus className="size-4" aria-hidden />,
          onSelect: () => setSessionToEnroll(session),
        })
      }
      if (abilities.canUpdateSession && canEditSession(session.status)) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setSessionToEdit(session),
        })
      }
      if (abilities.canUpdateSession && canCancelSession(session.status)) {
        actions.push({
          id: "cancel",
          label: t("session.cancel.submitLabel"),
          icon: <Ban className="size-4" aria-hidden />,
          onSelect: () => setSessionToCancel(session),
        })
      }
      if (abilities.canDeleteSession && canDeleteSession(session)) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setSessionToDelete(session),
        })
      }
      return actions
    },
    [
      t,
      abilities.canCreateEnrollment,
      abilities.canUpdateSession,
      abilities.canDeleteSession,
    ],
  )

  /* columns + table */
  const columnsCopy: SessionColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      course: t("table.course"),
      starts: t("table.starts"),
      location: t("table.location"),
      capacity: t("table.capacity"),
      trainer: t("table.trainer"),
      status: t("table.status"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getSessionStatusLabel,
      getSessionName,
      getCourseName,
      seatsLabel: (session) =>
        t("session.details.seats")
          .replace("{taken}", String(session.enrolledCount))
          .replace("{capacity}", String(session.capacity)),
      formatDateTime,
      formatDate,
      unknownCourse: t("table.unknownCourse"),
    }),
    [
      t,
      getSessionStatusLabel,
      getSessionName,
      getCourseName,
      formatDateTime,
      formatDate,
    ],
  )

  const columns = useMemo(
    () => createSessionColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<TrainingSessionDto>({
    data: sessions,
    columns,
    getRowId: (session) => session.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setSessionToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!sessionToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        sessionId: sessionToDelete.id,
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
          {title ?? t("list.sessions.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.sessions.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("tabs.status.aria")}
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
              ? t("tabs.status.all")
              : getSessionStatusLabel(item as TrainingSessionStatus),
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
            placeholder={t("list.sessions.search.placeholder")}
            clearLabel={t("list.sessions.search.clear")}
          />
        }
        actions={
          abilities.canCreateSession ? (
            <SessionButton orgId={orgId} initialCourseId={courseId} />
          ) : null
        }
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
            testId="session-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="session-list-stale-error"
            variant="banner"
          />
        }

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("session.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("session.empty.description")}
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

      {sessionToEdit ? (
        <SessionButton
          orgId={orgId}
          session={sessionToEdit}
          onDone={() => setSessionToEdit(null)}
          defaultOpen
        />
      ) : null}

      {sessionToEnroll ? (
        <EnrollmentButton
          orgId={orgId}
          initialSessionId={sessionToEnroll.id}
          onDone={() => setSessionToEnroll(null)}
          defaultOpen
        />
      ) : null}

      {sessionToCancel ? (
        <CancelSessionDialog
          orgId={orgId}
          sessionId={sessionToCancel.id}
          sessionName={getSessionName(sessionToCancel)}
          open
          onOpenChange={(open) => {
            if (!open) setSessionToCancel(null)
          }}
        />
      ) : null}

      <TrainingConfirmDialog
        open={sessionToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("session.delete.title")}
        description={
          sessionToDelete
            ? t("session.delete.description").replace(
                "{name}",
                getSessionName(sessionToDelete),
              )
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isPending={deleteMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  )
}
