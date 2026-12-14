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

import {
  useDeleteExpenseCategoryMutation,
  useExpenseAbilities,
  useExpenseCategoryListQuery,
} from "../expenses-api.js"
import {
  ExpenseCategoryButton,
  UpdateExpenseCategoryDialog,
} from "../forms/index.js"
import { getExpenseCategoryDisplayName } from "../lib/expense-preview.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import { EXPENSE_CATEGORY_STATUSES } from "../types.js"
import type {
  ExpenseCategoryDto,
  ExpenseCategoryScope,
  ExpenseCategoryStatus,
} from "../types.js"
import {
  createExpenseCategoryColumns,
  type ExpenseCategoryColumnsCopy,
} from "./expense-category-columns.js"
import { ExpenseCategoryMobileCard } from "./expense-category-mobile-card.js"

const SCOPES: readonly ExpenseCategoryScope[] = [
  "all",
  ...EXPENSE_CATEGORY_STATUSES,
]

export type ExpenseCategoryListProps = {
  orgId: string
  /** Override the heading (the claims page renders this list in a tab). */
  title?: string
  description?: string
  /** Override the empty state. */
  emptyTitle?: string
  emptyDescription?: string
  /** Status tab the list opens on. */
  initialScope?: ExpenseCategoryScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ExpenseCategoryList({
  orgId,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: ExpenseCategoryListProps) {
  const { t, i18n } = useTranslation("expenses")

  /* state */
  const [scope, setScope] = useState<ExpenseCategoryScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [categoryToEdit, setCategoryToEdit] =
    useState<ExpenseCategoryDto | null>(null)
  const [categoryToDelete, setCategoryToDelete] =
    useState<ExpenseCategoryDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { categories, total, isLoading, isError, error, refetch } =
    useExpenseCategoryListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useExpenseAbilities(orgId)
  const { getCategoryStatusLabel } = useExpenseLabels()
  const deleteMutation = useDeleteExpenseCategoryMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && categories.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, categories.length, pagination.pageIndex])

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

  // Categories carry no currency of their own; thresholds display with
  // 2 decimals (USD).
  const formatMoney = useCallback(
    (amountMinor: string) => formatMinorAmount(amountMinor, "USD"),
    [],
  )

  const getCategoryDisplayName = useCallback(
    (category: ExpenseCategoryDto) =>
      getExpenseCategoryDisplayName(category, i18n.language),
    [i18n.language],
  )

  const describeCategory = useCallback(
    (category: ExpenseCategoryDto) => getCategoryDisplayName(category),
    [getCategoryDisplayName],
  )

  /* row actions: edit → delete (categories are the only expenses
   * document with a delete endpoint; claims/advances/loans cancel). */
  const getActions = useCallback(
    (category: ExpenseCategoryDto): RowAction[] => {
      const actions: RowAction[] = []
      if (abilities.canUpdateCategory) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setCategoryToEdit(category),
        })
      }
      if (abilities.canDeleteCategory) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setCategoryToDelete(category),
        })
      }
      return actions
    },
    [t, abilities.canUpdateCategory, abilities.canDeleteCategory],
  )

  /* columns + table */
  const columnsCopy: ExpenseCategoryColumnsCopy = useMemo(
    () => ({
      code: t("category.table.code"),
      name: t("category.table.name"),
      requiresReceipt: t("category.table.requiresReceipt"),
      threshold: t("category.table.threshold"),
      status: t("table.status"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getCategoryStatusLabel,
      formatDate,
      formatMoney,
      getCategoryDisplayName,
      yes: t("category.table.yes"),
      no: t("category.table.no"),
      noThreshold: t("category.table.noThreshold"),
    }),
    [
      t,
      getCategoryStatusLabel,
      formatDate,
      formatMoney,
      getCategoryDisplayName,
    ],
  )

  const columns = useMemo(
    () => createExpenseCategoryColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ExpenseCategoryDto>({
    data: categories,
    columns,
    getRowId: (category) => category.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  const handleDelete = async () => {
    if (!categoryToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        expenseCategoryId: categoryToDelete.id,
      })
      setCategoryToDelete(null)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("category.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("category.list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("category.list.tabs.aria")}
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
              ? t("category.list.tabs.all")
              : t(`category.list.tabs.${item as ExpenseCategoryStatus}`),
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
            placeholder={t("category.list.search.placeholder")}
            clearLabel={t("category.list.search.clear")}
          />
        }
        actions={
          abilities.canCreateCategory ? (
            <ExpenseCategoryButton orgId={orgId} />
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
            testId="expense-category-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="expense-category-list-stale-error"
            variant="banner"
          />
        }
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("category.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("category.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <ExpenseCategoryMobileCard
            category={row.original}
            copy={{
              codeLabel: t("category.table.code"),
              requiresReceiptLabel: t("category.table.requiresReceipt"),
              thresholdLabel: t("category.table.threshold"),
              createdLabel: t("table.created"),
              getCategoryStatusLabel,
              formatDate,
              formatMoney,
              getCategoryDisplayName,
              yes: t("category.table.yes"),
              no: t("category.table.no"),
              noThreshold: t("category.table.noThreshold"),
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor").replace(
              "{name}",
              describeCategory(row.original),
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

      {categoryToEdit ? (
        <UpdateExpenseCategoryDialog
          orgId={orgId}
          category={categoryToEdit}
          open
          onOpenChange={(open) => {
            if (!open) setCategoryToEdit(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={categoryToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCategoryToDelete(null)
            setActionError(null)
          }
        }}
        title={t("category.delete.title")}
        description={
          actionError ??
          t("category.delete.description").replace(
            "{name}",
            categoryToDelete ? describeCategory(categoryToDelete) : "",
          )
        }
        confirmLabel={t("category.delete.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  )
}
