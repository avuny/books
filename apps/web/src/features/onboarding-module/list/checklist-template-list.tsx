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
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useChecklistTemplateListQuery,
  useDeleteChecklistTemplateMutation,
  useOnboardingAbilities,
} from "../onboarding-api.js"
import { CHECKLIST_TEMPLATE_TYPES } from "../types.js"
import type {
  ChecklistTemplateDto,
  ChecklistTemplateScope,
  ChecklistTemplateType,
} from "../types.js"
import { ChecklistTemplateButton } from "../forms/index.js"
import {
  createChecklistTemplateColumns,
  type ChecklistTemplateColumnsCopy,
} from "./checklist-template-columns.js"

const SCOPES: readonly ChecklistTemplateScope[] = [
  "all",
  ...CHECKLIST_TEMPLATE_TYPES,
]

export type ChecklistTemplateListProps = {
  orgId: string
  /** The page decides how to open the template editor for a template. */
  onViewTemplate: (templateId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: ChecklistTemplateScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ChecklistTemplateList({
  orgId,
  onViewTemplate,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: ChecklistTemplateListProps) {
  const { t } = useTranslation("onboarding")

  /* state */
  const [scope, setScope] = useState<ChecklistTemplateScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [templateToEdit, setTemplateToEdit] =
    useState<ChecklistTemplateDto | null>(null)
  const [templateToDelete, setTemplateToDelete] =
    useState<ChecklistTemplateDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { templates, total, isLoading, isError, error, refetch } =
    useChecklistTemplateListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useOnboardingAbilities(orgId)
  const { getChecklistTemplateTypeLabel, formatDate } = useOnboardingLabels()
  const deleteMutation = useDeleteChecklistTemplateMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && templates.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, templates.length, pagination.pageIndex])

  /* row actions: view → edit → delete */
  const getActions = useCallback(
    (template: ChecklistTemplateDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewTemplate(template.id),
        },
      ]
      if (abilities.canUpdateTemplate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setTemplateToEdit(template),
        })
      }
      if (abilities.canDeleteTemplate) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setTemplateToDelete(template),
        })
      }
      return actions
    },
    [
      t,
      onViewTemplate,
      abilities.canUpdateTemplate,
      abilities.canDeleteTemplate,
    ],
  )

  /* columns + table */
  const columnsCopy: ChecklistTemplateColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      type: t("table.type"),
      items: t("checklistTemplate.details.itemsTitle"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getTypeLabel: getChecklistTemplateTypeLabel,
      formatDate,
    }),
    [t, getChecklistTemplateTypeLabel, formatDate],
  )

  const columns = useMemo(
    () => createChecklistTemplateColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ChecklistTemplateDto>({
    data: templates,
    columns,
    getRowId: (template) => template.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setTemplateToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!templateToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        templateId: templateToDelete.id,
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
          {title ?? t("list.checklistTemplates.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.checklistTemplates.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.checklistTemplates.tabs.aria")}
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
              ? t("list.checklistTemplates.tabs.all")
              : t(
                  `list.checklistTemplates.tabs.${item as ChecklistTemplateType}`,
                ),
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
            placeholder={t("list.checklistTemplates.search.placeholder")}
            clearLabel={t("list.checklistTemplates.search.clear")}
          />
        }
        actions={
          abilities.canCreateTemplate ? (
            <ChecklistTemplateButton orgId={orgId} />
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
            testId="checklist-template-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="checklist-template-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(template) => onViewTemplate(template.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("checklistTemplate.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("checklistTemplate.empty.description")}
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

      {templateToEdit ? (
        <ChecklistTemplateButton
          orgId={orgId}
          template={templateToEdit}
          onDone={() => setTemplateToEdit(null)}
        />
      ) : null}

      <ConfirmDialog
        open={templateToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("checklistTemplate.delete.title")}
        description={
          templateToDelete
            ? t("checklistTemplate.delete.description").replace(
                "{name}",
                templateToDelete.nameEn,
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
