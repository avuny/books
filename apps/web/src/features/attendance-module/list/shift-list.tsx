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
  type DataTablePaginationCopy,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { allowedAttendanceResourceActions } from "../lib/attendance-transitions.js"
import { getShiftDisplayName } from "../lib/attendance-preview.js"
import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
import {
  ShiftAssignmentButton,
  ShiftAssignmentDialog,
  ShiftButton,
  ShiftDialog,
} from "../forms/index.js"
import {
  useAttendanceEmployeeNames,
  useDeleteShiftAssignmentMutation,
  useDeleteShiftMutation,
  useShiftAbilities,
  useShiftAssignmentAbilities,
  useShiftAssignmentListQuery,
  useShiftListQuery,
  useShiftNames,
} from "../attendance-api.js"
import { ATTENDANCE_STATUSES } from "../types.js"
import type {
  AttendanceStatusScope,
  ShiftAssignmentDto,
  ShiftDto,
} from "../types.js"
import {
  createShiftColumns,
  type ShiftColumnsCopy,
} from "./shift-columns.js"
import { ShiftMobileCard } from "./shift-mobile-card.js"
import {
  createShiftAssignmentColumns,
  type ShiftAssignmentColumnsCopy,
} from "./shift-assignment-columns.js"
import { ShiftAssignmentMobileCard } from "./shift-assignment-mobile-card.js"

const SCOPES: readonly AttendanceStatusScope[] = ["all", ...ATTENDANCE_STATUSES]

export type ShiftListProps = {
  orgId: string
  /** The route decides how to navigate to the shift page. */
  onViewShift: (shiftId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Assignments live here as a tab (no route of their own), gated by the
// shift-assignment list permission.
export function ShiftList({ orgId, onViewShift }: ShiftListProps) {
  const { t, i18n } = useTranslation("attendance")

  /* state */
  const [tab, setTab] = useState<"shifts" | "assignments">("shifts")
  const [scope, setScope] = useState<AttendanceStatusScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [assignmentPagination, setAssignmentPagination] =
    useState<PaginationState>({ pageIndex: 0, pageSize: 20 })
  const [shiftToEdit, setShiftToEdit] = useState<ShiftDto | null>(null)
  const [shiftToDelete, setShiftToDelete] = useState<ShiftDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [assignmentToEdit, setAssignmentToEdit] =
    useState<ShiftAssignmentDto | null>(null)
  const [assignmentToDelete, setAssignmentToDelete] =
    useState<ShiftAssignmentDto | null>(null)
  const [assignmentDeleteError, setAssignmentDeleteError] = useState<
    string | null
  >(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )
  const resetAssignmentPage = useCallback(
    () => setAssignmentPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { shifts, total, isLoading, isError, error, refetch } = useShiftListQuery(
    orgId,
    {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    },
  )
  const assignmentsQuery = useShiftAssignmentListQuery(orgId, {
    page: assignmentPagination.pageIndex + 1,
    pageSize: assignmentPagination.pageSize,
    search,
  })
  const abilities = useShiftAbilities(orgId)
  const assignmentAbilities = useShiftAssignmentAbilities(orgId)
  const { getStatusLabel } = useAttendanceLabels()
  const { getEmployeeName } = useAttendanceEmployeeNames(orgId)
  const { getShiftName } = useShiftNames(orgId)
  const deleteMutation = useDeleteShiftMutation(orgId)
  const deleteAssignmentMutation = useDeleteShiftAssignmentMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && shifts.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, shifts.length, pagination.pageIndex])
  useEffect(() => {
    if (
      !assignmentsQuery.isLoading &&
      assignmentsQuery.assignments.length === 0 &&
      assignmentPagination.pageIndex > 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAssignmentPagination((c) => ({
        ...c,
        pageIndex: c.pageIndex - 1,
      }))
    }
  }, [
    assignmentsQuery.isLoading,
    assignmentsQuery.assignments.length,
    assignmentPagination.pageIndex,
  ])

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
    [i18n.language],
  )

  /* row actions: view → edit → delete (destructive, separated) */
  const getShiftActions = useCallback(
    (shift: ShiftDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewShift(shift.id),
        },
      ]
      const allowed = allowedAttendanceResourceActions(shift.status)
      if (abilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setShiftToEdit(shift),
        })
      }
      if (abilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setShiftToDelete(shift),
        })
      }
      return actions
    },
    [t, onViewShift, abilities.canUpdate, abilities.canDelete],
  )

  const getAssignmentActions = useCallback(
    (assignment: ShiftAssignmentDto): RowAction[] => {
      const actions: RowAction[] = []
      if (assignmentAbilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setAssignmentToEdit(assignment),
        })
      }
      if (assignmentAbilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setAssignmentToDelete(assignment),
        })
      }
      return actions
    },
    [t, assignmentAbilities.canUpdate, assignmentAbilities.canDelete],
  )

  /* columns + tables */
  const shiftColumnsCopy: ShiftColumnsCopy = useMemo(
    () => ({
      name: t("shift.table.name"),
      code: t("shift.table.code"),
      startTime: t("shift.table.startTime"),
      endTime: t("shift.table.endTime"),
      breakMinutes: t("shift.table.breakMinutes"),
      graceMinutes: t("shift.table.graceMinutes"),
      status: t("shift.table.status"),
      created: t("shift.table.created"),
      actions: t("shift.table.actions"),
      actionsFor: (name) => t("shift.table.actionsFor", { name }),
      getStatusLabel,
      formatDate,
    }),
    [t, getStatusLabel, formatDate],
  )

  const shiftColumns = useMemo(
    () => createShiftColumns({ copy: shiftColumnsCopy, getActions: getShiftActions }),
    [shiftColumnsCopy, getShiftActions],
  )

  const shiftTable = useDataTable<ShiftDto>({
    data: shifts,
    columns: shiftColumns,
    getRowId: (shift) => shift.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const shiftPaginationProps = getTablePaginationProps(shiftTable)

  const assignmentColumnsCopy: ShiftAssignmentColumnsCopy = useMemo(
    () => ({
      employee: t("shiftAssignment.table.employee"),
      shift: t("shiftAssignment.table.shift"),
      effectiveFrom: t("shiftAssignment.table.effectiveFrom"),
      effectiveTo: t("shiftAssignment.table.effectiveTo"),
      created: t("shiftAssignment.table.created"),
      actions: t("shiftAssignment.table.actions"),
      actionsFor: (name) => t("shiftAssignment.table.actionsFor", { name }),
      getEmployeeName,
      unknownEmployee: t("record.table.unknownEmployee"),
      getShiftName,
      unknownShift: t("shiftAssignment.table.unknownShift"),
      formatDate,
    }),
    [t, getEmployeeName, getShiftName, formatDate],
  )

  const assignmentColumns = useMemo(
    () =>
      createShiftAssignmentColumns({
        copy: assignmentColumnsCopy,
        getActions: getAssignmentActions,
      }),
    [assignmentColumnsCopy, getAssignmentActions],
  )

  const assignmentTable = useDataTable<ShiftAssignmentDto>({
    data: assignmentsQuery.assignments,
    columns: assignmentColumns,
    getRowId: (assignment) => assignment.id,
    manual: true,
    rowCount: assignmentsQuery.total,
    pagination: assignmentPagination,
    onPaginationChange: setAssignmentPagination,
  })
  const assignmentPaginationProps = getTablePaginationProps(assignmentTable)

  const paginationCopy = useMemo<DataTablePaginationCopy>(
    () => ({
      navLabel: t("pagination.nav"),
      previous: t("pagination.previous"),
      next: t("pagination.next"),
      rowsPerPage: t("pagination.rowsPerPage"),
      summary: ({ from, to, total: count }) =>
        t("pagination.summary", { from, to, total: count }),
      pageOf: (page, pageCount) => t("pagination.pageOf", { page, pageCount }),
      pageLabel: (page) => t("pagination.goTo", { page }),
    }),
    [t],
  )

  /* delete */
  const closeDeleteDialog = () => {
    setShiftToDelete(null)
    setDeleteError(null)
  }
  const handleDeleteShift = async () => {
    if (!shiftToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        shiftId: shiftToDelete.id,
      })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }
  const closeAssignmentDeleteDialog = () => {
    setAssignmentToDelete(null)
    setAssignmentDeleteError(null)
  }
  const handleDeleteAssignment = async () => {
    if (!assignmentToDelete) return
    setAssignmentDeleteError(null)
    try {
      await deleteAssignmentMutation.mutateAsync({
        orgId,
        assignmentId: assignmentToDelete.id,
      })
      closeAssignmentDeleteDialog()
    } catch (e) {
      setAssignmentDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("shift.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("shift.list.description")}
        </p>
      </div>

      {assignmentAbilities.canList ? (
        <DataTableViewTabs
          ariaLabel={t("shift.list.resourceTabs.aria")}
          value={tab}
          onValueChange={(value) => {
            if (value === "shifts" || value === "assignments") setTab(value)
          }}
          tabs={[
            { value: "shifts", label: t("shift.list.resourceTabs.shifts") },
            {
              value: "assignments",
              label: t("shift.list.resourceTabs.assignments"),
            },
          ]}
        />
      ) : null}

      {tab === "assignments" ? (
        <>
          <DataTableToolbar
            search={
              <DataTableSearch
                value={search}
                onChange={(next) => {
                  setSearch(next)
                  resetAssignmentPage()
                }}
                placeholder={t("shiftAssignment.list.search.placeholder")}
                clearLabel={t("shiftAssignment.list.search.clear")}
              />
            }
            actions={
              assignmentAbilities.canCreate ? (
                <ShiftAssignmentButton orgId={orgId} />
              ) : null
            }
          />

          <DataTable
            table={assignmentTable}
            isLoading={assignmentsQuery.isLoading}
            error={assignmentsQuery.isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={assignmentsQuery.error}
                onRetry={() => assignmentsQuery.refetch()}
                testId="shift-assignment-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={assignmentsQuery.error}
                onRetry={() => assignmentsQuery.refetch()}
                testId="shift-assignment-list-stale-error"
                variant="banner"
              />
            }
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("shiftAssignment.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("shiftAssignment.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <ShiftAssignmentMobileCard
                assignment={row.original}
                copy={{
                  shiftLabel: t("shiftAssignment.table.shift"),
                  effectiveFromLabel: t("shiftAssignment.table.effectiveFrom"),
                  effectiveToLabel: t("shiftAssignment.table.effectiveTo"),
                  createdLabel: t("shiftAssignment.table.created"),
                  getEmployeeName,
                  unknownEmployee: t("record.table.unknownEmployee"),
                  getShiftName,
                  unknownShift: t("shiftAssignment.table.unknownShift"),
                  formatDate,
                }}
                actions={getAssignmentActions(row.original)}
                actionsTriggerLabel={t("shiftAssignment.table.actionsFor", {
                  name:
                    getEmployeeName(row.original.employeeId) ??
                    t("record.table.unknownEmployee"),
                })}
              />
            )}
            footer={
              <DataTablePagination
                {...assignmentPaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {assignmentToEdit ? (
            <ShiftAssignmentDialog
              orgId={orgId}
              assignmentId={assignmentToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setAssignmentToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={assignmentToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeAssignmentDeleteDialog()
            }}
            title={t("shiftAssignment.delete.title")}
            description={
              assignmentDeleteError ??
              t("shiftAssignment.delete.description")
            }
            confirmLabel={t("actions.delete")}
            cancelLabel={t("actions.cancel")}
            isLoading={deleteAssignmentMutation.isPending}
            onConfirm={handleDeleteAssignment}
          />
        </>
      ) : (
        <>
          <DataTableViewTabs
            ariaLabel={t("shift.list.tabs.aria")}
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
                  ? t("shift.list.tabs.all")
                  : t(`shift.list.tabs.${item}`),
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
                placeholder={t("shift.list.search.placeholder")}
                clearLabel={t("shift.list.search.clear")}
              />
            }
            actions={
              abilities.canCreate ? <ShiftButton orgId={orgId} /> : null
            }
          />

          <DataTable
            table={shiftTable}
            isLoading={isLoading}
            error={isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="shift-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="shift-list-stale-error"
                variant="banner"
              />
            }
            onRowClick={(shift) => onViewShift(shift.id)}
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("shift.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("shift.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <ShiftMobileCard
                shift={row.original}
                copy={{
                  codeLabel: t("shift.table.code"),
                  startLabel: t("shift.table.startTime"),
                  endLabel: t("shift.table.endTime"),
                  createdLabel: t("shift.table.created"),
                  getStatusLabel,
                  formatDate,
                }}
                actions={getShiftActions(row.original)}
                actionsTriggerLabel={t("shift.table.actionsFor", {
                  name: getShiftDisplayName(row.original),
                })}
                onClick={() => onViewShift(row.original.id)}
              />
            )}
            footer={
              <DataTablePagination
                {...shiftPaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {shiftToEdit ? (
            <ShiftDialog
              orgId={orgId}
              shiftId={shiftToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setShiftToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={shiftToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeDeleteDialog()
            }}
            title={t("shift.delete.title")}
            description={
              deleteError ??
              t("shift.delete.description", {
                name: shiftToDelete
                  ? getShiftDisplayName(shiftToDelete)
                  : "",
              })
            }
            confirmLabel={t("actions.delete")}
            cancelLabel={t("actions.cancel")}
            isLoading={deleteMutation.isPending}
            onConfirm={handleDeleteShift}
          />
        </>
      )}
    </div>
  )
}
