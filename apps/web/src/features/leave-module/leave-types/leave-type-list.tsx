import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Pencil, Trash2 } from "lucide-react"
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

import { getLeaveTypeDisplayName } from "../lib/leave-preview.js"
import {
  useDeleteLeaveTypeMutation,
  useLeaveAbilities,
  useLeaveTypeListQuery,
} from "../leave-api.js"
import type { LeaveTypeDto, LeaveTypeStatus } from "../types.js"
import {
  LeaveTypeButton,
  LeaveTypeDialog,
} from "../forms/index.js"
import {
  createLeaveTypeColumns,
  type LeaveTypeColumnsCopy,
} from "./leave-type-columns.js"
import { LeaveTypeMobileCard } from "./leave-type-mobile-card.js"

const SCOPES: readonly ("all" | LeaveTypeStatus)[] = [
  "all",
  "DRAFT",
  "ACTIVE",
  "INACTIVE",
]

export type LeaveTypeListProps = {
  orgId: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function LeaveTypeList({ orgId }: LeaveTypeListProps) {
  const { t, i18n } = useTranslation("leave")

  /* state */
  const [scope, setScope] = useState<"all" | LeaveTypeStatus>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [typeToEdit, setTypeToEdit] = useState<LeaveTypeDto | null>(
    null,
  )
  const [typeToDelete, setTypeToDelete] =
    useState<LeaveTypeDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { leaveTypes, total, isLoading, isError, error, refetch } =
    useLeaveTypeListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      status: scope,
      search,
    })
  const abilities = useLeaveAbilities(orgId)
  const deleteMutation = useDeleteLeaveTypeMutation(orgId)

  useEffect(() => {
    if (!isLoading && leaveTypes.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, leaveTypes.length, pagination.pageIndex])

  const getTypeStatusLabel = useCallback(
    (status: LeaveTypeStatus) =>
      t(`leaveTypes.statuses.${status}`),
    [t],
  )

  /* row actions: edit → delete (destructive, separated) */
  const getActions = useCallback(
    (leaveType: LeaveTypeDto): RowAction[] => {
      const actions: RowAction[] = []
      if (abilities.canUpdateType) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setTypeToEdit(leaveType),
        })
      }
      if (abilities.canDeleteType) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setTypeToDelete(leaveType),
        })
      }
      return actions
    },
    [t, abilities.canUpdateType, abilities.canDeleteType],
  )

  /* columns + table */
  const columnsCopy: LeaveTypeColumnsCopy = useMemo(
    () => ({
      name: t("leaveTypes.table.name"),
      code: t("leaveTypes.table.code"),
      paid: t("leaveTypes.table.paid"),
      requiresAttachment: t("leaveTypes.table.requiresAttachment"),
      maxConsecutiveDays: t("leaveTypes.table.maxConsecutiveDays"),
      status: t("table.status"),
      actions: t("leaveTypes.table.actions"),
      actionsFor: (name) =>
        t("leaveTypes.table.actionsFor").replace("{name}", name),
      paidYes: t("fields.paid.options.yes"),
      paidNo: t("fields.paid.options.no"),
      requiredYes: t("fields.requiresAttachment.options.yes"),
      requiredNo: t("fields.requiresAttachment.options.no"),
      noLimit: t("leaveTypes.noLimit"),
      statusDraft: t("leaveTypes.statuses.DRAFT"),
      statusActive: t("leaveTypes.statuses.ACTIVE"),
      statusInactive: t("leaveTypes.statuses.INACTIVE"),
      language: i18n.language,
    }),
    [t, i18n.language],
  )

  const columns = useMemo(
    () => createLeaveTypeColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<LeaveTypeDto>({
    data: leaveTypes,
    columns,
    getRowId: (leaveType) => leaveType.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* delete */
  const closeDeleteDialog = () => {
    setTypeToDelete(null)
    setDeleteError(null)
  }
  const handleDelete = async () => {
    if (!typeToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        typeId: typeToDelete.id,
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
          {t("leaveTypes.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("leaveTypes.list.description")}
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
            item === "all" ? t("list.tabs.all") : getTypeStatusLabel(item),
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
          abilities.canCreateType ? (
            <LeaveTypeButton orgId={orgId} />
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
            testId="leave-type-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="leave-type-list-stale-error"
            variant="banner"
          />
        }
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("leaveTypes.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("leaveTypes.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <LeaveTypeMobileCard
            leaveType={row.original}
            copy={{
              codeLabel: t("leaveTypes.table.code"),
              paidLabel: t("leaveTypes.table.paid"),
              requiresAttachmentLabel: t(
                "leaveTypes.table.requiresAttachment",
              ),
              maxConsecutiveDaysLabel: t(
                "leaveTypes.table.maxConsecutiveDays",
              ),
              statusLabel: t("table.status"),
              paidYes: t("fields.paid.options.yes"),
              paidNo: t("fields.paid.options.no"),
              requiredYes: t("fields.requiresAttachment.options.yes"),
              requiredNo: t("fields.requiresAttachment.options.no"),
              noLimit: t("leaveTypes.noLimit"),
              statusDraft: t("leaveTypes.statuses.DRAFT"),
              statusActive: t("leaveTypes.statuses.ACTIVE"),
              statusInactive: t("leaveTypes.statuses.INACTIVE"),
              language: i18n.language,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("leaveTypes.table.actionsFor").replace(
              "{name}",
              getLeaveTypeDisplayName(row.original, i18n.language),
            )}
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

      {typeToEdit ? (
        <LeaveTypeDialog
          orgId={orgId}
          leaveTypeId={typeToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setTypeToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={typeToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
        title={t("leaveTypes.delete.title")}
        description={
          deleteError ??
          t("leaveTypes.delete.description").replace(
            "{name}",
            typeToDelete
              ? getLeaveTypeDisplayName(typeToDelete, i18n.language)
              : "",
          )
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
