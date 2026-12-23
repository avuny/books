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
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { getEmployeeDisplayName } from "../lib/employee-preview.js"
import { allowedEmployeeActions } from "../lib/employee-transitions.js"
import { EmployeeButton, EmployeeDialog } from "../forms/index.js"
import {
  useDeleteEmployeeMutation,
  useEmployeeAbilities,
  useEmployeeListQuery,
} from "../employee-api.js"
import { useEmployeeLabels } from "../lib/use-employee-labels.js"
import { EMPLOYEE_STATUSES } from "../types.js"
import type {
  EmployeeListItemDto,
  EmployeeScope,
  EmployeeStatus,
} from "../types.js"
import {
  createEmployeeColumns,
  type EmployeeColumnsCopy,
} from "./employee-columns.js"
import { EmployeeMobileCard } from "./employee-mobile-card.js"

const SCOPES: readonly EmployeeScope[] = ["all", ...EMPLOYEE_STATUSES]

export type EmployeeListProps = {
  orgId: string
  /** The route decides how to navigate to the employee page. */
  onViewEmployee: (employeeId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function EmployeeList({ orgId, onViewEmployee }: EmployeeListProps) {
  const { t, i18n } = useTranslation("employee")

  /* state */
  const [scope, setScope] = useState<EmployeeScope>("all")
  const [search, setSearch] = useState("")
  const [departmentId, setDepartmentId] = useState("")
  const [branchId, setBranchId] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [employeeToEdit, setEmployeeToEdit] =
    useState<EmployeeListItemDto | null>(null)
  const [employeeToDelete, setEmployeeToDelete] =
    useState<EmployeeListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { employees, total, isLoading, isError, error, refetch } =
    useEmployeeListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      departmentId: departmentId.trim() || undefined,
      branchId: branchId.trim() || undefined,
    })
  const abilities = useEmployeeAbilities(orgId)
  const { getStatusLabel } = useEmployeeLabels()
  const deleteMutation = useDeleteEmployeeMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && employees.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, employees.length, pagination.pageIndex])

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

  const hasActiveFilters = departmentId !== "" || branchId !== ""
  const clearFilters = useCallback(() => {
    setDepartmentId("")
    setBranchId("")
    resetPage()
  }, [resetPage])

  /* row actions: view → edit → delete (destructive, separated) */
  const getActions = useCallback(
    (employee: EmployeeListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewEmployee(employee.id),
        },
      ]
      const allowed = allowedEmployeeActions(employee.status)
      if (abilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setEmployeeToEdit(employee),
        })
      }
      if (abilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setEmployeeToDelete(employee),
        })
      }
      return actions
    },
    [t, onViewEmployee, abilities.canUpdate, abilities.canDelete]
  )

  /* columns + table */
  const columnsCopy: EmployeeColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      code: t("table.code"),
      status: t("table.status"),
      department: t("table.department"),
      branch: t("table.branch"),
      hireDate: t("table.hireDate"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor", { name }),
      getStatusLabel,
      formatDate,
    }),
    [t, getStatusLabel, formatDate]
  )

  const columns = useMemo(
    () => createEmployeeColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<EmployeeListItemDto>({
    data: employees,
    columns,
    getRowId: (employee) => employee.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setEmployeeToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!employeeToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        employeeId: employeeToDelete.id,
      })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("list.description")}</p>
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
              : t(`list.tabs.${item as EmployeeStatus}`),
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
        actions={abilities.canCreate ? <EmployeeButton orgId={orgId} /> : null}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={departmentId}
          onChange={(event) => {
            setDepartmentId(event.target.value)
            resetPage()
          }}
          placeholder={t("list.filters.departmentPlaceholder")}
          aria-label={t("list.filters.department")}
          className="w-[220px]"
        />
        <Input
          value={branchId}
          onChange={(event) => {
            setBranchId(event.target.value)
            resetPage()
          }}
          placeholder={t("list.filters.branchPlaceholder")}
          aria-label={t("list.filters.branch")}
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
            testId="employee-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="employee-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(employee) => onViewEmployee(employee.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <EmployeeMobileCard
            employee={row.original}
            copy={{
              codeLabel: t("table.code"),
              departmentLabel: t("table.department"),
              branchLabel: t("table.branch"),
              hireDateLabel: t("table.hireDate"),
              createdLabel: t("table.created"),
              getStatusLabel,
              formatDate,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              name: getEmployeeDisplayName(row.original),
            })}
            onClick={() => onViewEmployee(row.original.id)}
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
                t("pagination.summary", { from, to, total: count }),
              pageOf: (page, pageCount) =>
                t("pagination.pageOf", { page, pageCount }),
              pageLabel: (page) => t("pagination.goTo", { page }),
            }}
          />
        }
      />

      {employeeToEdit ? (
        <EmployeeDialog
          orgId={orgId}
          employeeId={employeeToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setEmployeeToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={employeeToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", {
            name: employeeToDelete
              ? getEmployeeDisplayName(employeeToDelete)
              : "",
          })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
