
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Ban, Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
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
  canCancelEnrollment,
  canDeleteEnrollment,
  canEditEnrollment,
} from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import {
  useDeleteEnrollmentMutation,
  useEnrollmentListQuery,
  useTrainingAbilities,
} from "../training-api.js"
import { ENROLLMENT_STATUSES } from "../types.js"
import type {
  EnrollmentDto,
  EnrollmentScope,
  EnrollmentStatus,
} from "../types.js"
import {
  CancelEnrollmentDialog,
  EnrollmentButton,
  TrainingConfirmDialog,
} from "../forms/index.js"
import {
  createEnrollmentColumns,
  type EnrollmentColumnsCopy,
} from "./enrollment-columns.js"

const SCOPES: readonly EnrollmentScope[] = ["all", ...ENROLLMENT_STATUSES]

export type EnrollmentListProps = {
  orgId: string
  /** Restrict to one session (roster) or one employee. */
  sessionId?: string
  employeeId?: string
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: EnrollmentScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function EnrollmentList({
  orgId,
  sessionId,
  employeeId,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: EnrollmentListProps) {
  const { t } = useTranslation("training")

  /* state */
  const [scope, setScope] = useState<EnrollmentScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [enrollmentToEdit, setEnrollmentToEdit] =
    useState<EnrollmentDto | null>(null)
  const [enrollmentToCancel, setEnrollmentToCancel] =
    useState<EnrollmentDto | null>(null)
  const [enrollmentToDelete, setEnrollmentToDelete] =
    useState<EnrollmentDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { enrollments, total, isLoading, isError, error, refetch } =
    useEnrollmentListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      sessionId,
      employeeId,
    })
  const abilities = useTrainingAbilities(orgId)
  const {
    getEnrollmentStatusLabel,
    getEnrollmentResultLabel,
    pickName,
    formatDate,
    formatDateTime,
  } = useTrainingLabels()
  const deleteMutation = useDeleteEnrollmentMutation(orgId)

  useEffect(() => {
    if (!isLoading && enrollments.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, enrollments.length, pagination.pageIndex])

  /* row actions: edit -> cancel -> delete */
  const getActions = useCallback(
    (enrollment: EnrollmentDto): RowAction[] => {
      const actions: RowAction[] = []
      if (
        abilities.canUpdateEnrollment &&
        canEditEnrollment(enrollment.status)
      ) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setEnrollmentToEdit(enrollment),
        })
      }
      if (
        abilities.canUpdateEnrollment &&
        canCancelEnrollment(enrollment.status)
      ) {
        actions.push({
          id: "cancel",
          label: t("enrollment.cancel.submitLabel"),
          icon: <Ban className="size-4" aria-hidden />,
          onSelect: () => setEnrollmentToCancel(enrollment),
        })
      }
      if (
        abilities.canDeleteEnrollment &&
        canDeleteEnrollment(enrollment.status)
      ) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setEnrollmentToDelete(enrollment),
        })
      }
      return actions
    },
    [t, abilities.canUpdateEnrollment, abilities.canDeleteEnrollment],
  )

  /* columns + table */
  const columnsCopy: EnrollmentColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      course: t("table.course"),
      starts: t("table.starts"),
      status: t("table.status"),
      result: t("table.result"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getEnrollmentStatusLabel,
      getResultLabel: getEnrollmentResultLabel,
      getCourseName: (enrollment) =>
        pickName(enrollment.courseNameEn, enrollment.courseNameAr),
      formatDateTime,
      formatDate,
      unknownEmployee: t("table.unknownEmployee"),
      unknownCourse: t("table.unknownCourse"),
    }),
    [
      t,
      getEnrollmentStatusLabel,
      getEnrollmentResultLabel,
      pickName,
      formatDateTime,
      formatDate,
    ],
  )

  const columns = useMemo(
    () => createEnrollmentColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<EnrollmentDto>({
    data: enrollments,
    columns,
    getRowId: (enrollment) => enrollment.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setEnrollmentToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!enrollmentToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        enrollmentId: enrollmentToDelete.id,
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
          {title ?? t("list.enrollments.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.enrollments.description")}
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
              : getEnrollmentStatusLabel(item as EnrollmentStatus),
        }))}
      />

      <DataTableToolbar
        actions={
          abilities.canCreateEnrollment ? (
            <EnrollmentButton orgId={orgId} initialSessionId={sessionId} />
          ) : null
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}

        errorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="enrollment-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="enrollment-list-stale-error"
            variant="banner"
          />
        }

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("enrollment.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("enrollment.empty.description")}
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

      {enrollmentToEdit ? (
        <EnrollmentButton
          orgId={orgId}
          enrollment={enrollmentToEdit}
          onDone={() => setEnrollmentToEdit(null)}
          defaultOpen
        />
      ) : null}

      {enrollmentToCancel ? (
        <CancelEnrollmentDialog
          orgId={orgId}
          enrollmentId={enrollmentToCancel.id}
          open
          onOpenChange={(open) => {
            if (!open) setEnrollmentToCancel(null)
          }}
        />
      ) : null}

      <TrainingConfirmDialog
        open={enrollmentToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("enrollment.delete.title")}
        description={t("enrollment.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isPending={deleteMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  )
}
