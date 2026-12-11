import { useCallback, useMemo, useState } from "react"
import { Eye, Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTable,
  DataTableSearch,
  DataTableToolbar,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  canDeleteReviewTemplate,
  canEditReviewTemplate,
} from "../lib/performance-transitions.js"
import { usePerformanceLabels } from "../lib/use-performance-labels.js"
import {
  useDeleteReviewTemplateMutation,
  usePerformanceAbilities,
  useReviewTemplateListQuery,
} from "../performance-api.js"
import type { ReviewCycleStatus, ReviewTemplateDto } from "../types.js"
import { ReviewTemplateButton } from "../forms/index.js"
import {
  createReviewTemplateColumns,
  type ReviewTemplateColumnsCopy,
} from "./review-template-columns.js"

export type ReviewTemplateListProps = {
  orgId: string
  cycleId: string
  /** The cycle's status: templates change only while it is not CLOSED (R2). */
  cycleStatus: ReviewCycleStatus
  /** The page decides how to show the template detail (in place, as a tab). */
  onViewTemplate: (templateId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Templates are nested rows under their cycle (D-PERF-1): no status tabs,
// no pagination — a cycle holds a handful of templates at most.
export function ReviewTemplateList({
  orgId,
  cycleId,
  cycleStatus,
  onViewTemplate,
  title,
  description,
  emptyTitle,
  emptyDescription,
}: ReviewTemplateListProps) {
  const { t } = useTranslation("performance")

  /* state */
  const [search, setSearch] = useState("")
  const [templateToEdit, setTemplateToEdit] =
    useState<ReviewTemplateDto | null>(null)
  const [templateToDelete, setTemplateToDelete] =
    useState<ReviewTemplateDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  /* data */
  const { templates, isLoading, isError, error, refetch } =
    useReviewTemplateListQuery(orgId, cycleId, 1, 100, search)
  const abilities = usePerformanceAbilities(orgId)
  const { formatDate } = usePerformanceLabels()
  const deleteMutation = useDeleteReviewTemplateMutation(orgId)

  /* row actions: view → edit → delete */
  const getActions = useCallback(
    (template: ReviewTemplateDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewTemplate(template.id),
        },
      ]
      if (
        abilities.canUpdateReviewTemplate &&
        canEditReviewTemplate(cycleStatus)
      ) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setTemplateToEdit(template),
        })
      }
      if (
        abilities.canDeleteReviewTemplate &&
        canDeleteReviewTemplate(cycleStatus)
      ) {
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
      cycleStatus,
      abilities.canUpdateReviewTemplate,
      abilities.canDeleteReviewTemplate,
    ],
  )

  /* columns + table */
  const columnsCopy: ReviewTemplateColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      sections: t("fields.sections.label"),
      rating: t("table.rating"),
      active: t("fields.isActive.label"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      formatDate,
    }),
    [t, formatDate],
  )

  const columns = useMemo(
    () => createReviewTemplateColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ReviewTemplateDto>({
    data: templates,
    columns,
    getRowId: (template) => template.id,
    // One page holds every template of the cycle (fetched pageSize 100);
    // client-side pagination at 100 keeps all of them on screen.
    initialPageSize: 100,
  })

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
        cycleId,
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
          {title ?? t("list.reviewTemplates.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.reviewTemplates.description")}
        </p>
      </div>

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={(next) => setSearch(next)}
            placeholder={t("list.reviewTemplates.search.placeholder")}
            clearLabel={t("list.reviewTemplates.search.clear")}
          />
        }
        actions={
          abilities.canCreateReviewTemplate &&
          canEditReviewTemplate(cycleStatus) ? (
            <ReviewTemplateButton orgId={orgId} cycleId={cycleId} />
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
            testId="review-template-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="review-template-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(template) => onViewTemplate(template.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("reviewTemplate.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("reviewTemplate.empty.description")}
            </p>
          </div>
        }
      />

      {templateToEdit ? (
        <ReviewTemplateButton
          orgId={orgId}
          cycleId={cycleId}
          template={templateToEdit}
          onDone={() => setTemplateToEdit(null)}
          defaultOpen
        />
      ) : null}

      <ConfirmDialog
        open={templateToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("reviewTemplate.delete.title")}
        description={
          templateToDelete
            ? t("reviewTemplate.delete.description").replace(
                "{name}",
                templateToDelete.name,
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
