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
  canCancelChecklistInstance,
  canDeleteChecklistInstance,
} from "../lib/onboarding-transitions.js"
import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useCancelChecklistInstanceMutation,
  useChecklistInstanceListQuery,
  useDeleteChecklistInstanceMutation,
  useOnboardingAbilities,
  useTemplateNames,
} from "../onboarding-api.js"
import { CHECKLIST_INSTANCE_STATUSES } from "../types.js"
import type {
  ChecklistInstanceDto,
  ChecklistInstanceScope,
  ChecklistInstanceStatus,
} from "../types.js"
import { ChecklistInstanceButton } from "../forms/index.js"
import {
  createChecklistInstanceColumns,
  type ChecklistInstanceColumnsCopy,
} from "./checklist-instance-columns.js"

const SCOPES: readonly ChecklistInstanceScope[] = [
  "all",
  ...CHECKLIST_INSTANCE_STATUSES,
]

export type ChecklistInstanceListProps = {
  orgId: string
  /** The route decides how to navigate to the instance page. */
  onViewInstance: (checklistInstanceId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: ChecklistInstanceScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ChecklistInstanceList({
  orgId,
  onViewInstance,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: ChecklistInstanceListProps) {
  const { t } = useTranslation("onboarding")

  /* state */
  const [scope, setScope] = useState<ChecklistInstanceScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [instanceToEdit, setInstanceToEdit] =
    useState<ChecklistInstanceDto | null>(null)
  const [instanceToDelete, setInstanceToDelete] =
    useState<ChecklistInstanceDto | null>(null)
  const [instanceToCancel, setInstanceToCancel] =
    useState<ChecklistInstanceDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { instances, total, isLoading, isError, error, refetch } =
    useChecklistInstanceListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
    })
  const abilities = useOnboardingAbilities(orgId)
  const { getChecklistInstanceStatusLabel, formatDate } = useOnboardingLabels()
  const { getTemplateName } = useTemplateNames(orgId)
  const deleteMutation = useDeleteChecklistInstanceMutation(orgId)
  const cancelMutation = useCancelChecklistInstanceMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && instances.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, instances.length, pagination.pageIndex])

  /* row actions: view → cancel → edit → delete */
  const getActions = useCallback(
    (instance: ChecklistInstanceDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewInstance(instance.id),
        },
      ]
      if (
        abilities.canCancelInstance &&
        canCancelChecklistInstance(instance.status)
      ) {
        actions.push({
          id: "cancel",
          label: t("actions.cancel"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setInstanceToCancel(instance),
        })
      }
      if (abilities.canUpdateInstance) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setInstanceToEdit(instance),
        })
      }
      if (
        abilities.canDeleteInstance &&
        canDeleteChecklistInstance(instance.status)
      ) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setInstanceToDelete(instance),
        })
      }
      return actions
    },
    [
      t,
      onViewInstance,
      abilities.canCancelInstance,
      abilities.canUpdateInstance,
      abilities.canDeleteInstance,
    ],
  )

  /* columns + table */
  const columnsCopy: ChecklistInstanceColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      template: t("table.template"),
      status: t("table.status"),
      due: t("table.due"),
      progress: t("checklistInstance.details.progressTitle"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getChecklistInstanceStatusLabel,
      formatDate,
      getTemplateName,
      unknownEmployee: t("table.unknownEmployee"),
      unknownTemplate: t("table.unknownTemplate"),
    }),
    [t, getChecklistInstanceStatusLabel, formatDate, getTemplateName],
  )

  const columns = useMemo(
    () => createChecklistInstanceColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ChecklistInstanceDto>({
    data: instances,
    columns,
    getRowId: (instance) => instance.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setInstanceToDelete(null)
    setInstanceToCancel(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!instanceToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        instanceId: instanceToDelete.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!instanceToCancel) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        instanceId: instanceToCancel.id,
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
          {title ?? t("list.checklistInstances.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.checklistInstances.description")}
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
              : t(
                  `list.checklistInstances.tabs.${item as ChecklistInstanceStatus}`,
                ),
        }))}
      />

      <DataTableToolbar
        actions={
          abilities.canCreateInstance ? (
            <ChecklistInstanceButton orgId={orgId} />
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
            testId="checklist-instance-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="checklist-instance-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(instance) => onViewInstance(instance.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("checklistInstance.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("checklistInstance.empty.description")}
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

      {instanceToEdit ? (
        <ChecklistInstanceButton
          orgId={orgId}
          instance={instanceToEdit}
          onDone={() => setInstanceToEdit(null)}
          defaultOpen
        />
      ) : null}

      <ConfirmDialog
        open={instanceToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("checklistInstance.delete.title")}
        description={t("checklistInstance.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />

      <ConfirmDialog
        open={instanceToCancel !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("checklistInstance.cancel.title")}
        description={t("checklistInstance.cancel.description")}
        confirmLabel={t("checklistInstance.cancel.submitLabel")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleCancel}
        isLoading={cancelMutation.isPending}
      />
    </div>
  )
}
