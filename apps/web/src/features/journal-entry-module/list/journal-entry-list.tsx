import { useCallback, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye } from "lucide-react"
import { useTranslation } from "react-i18next"
import { ApiErrorState } from "@/components/query-error-state"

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

import { useJournalEntryList } from "../journal-entry-api"
import { useJournalEntryLabels } from "../lib"
import type { JournalEntryListItemDto, JournalEntryScope } from "../types"
import { createJournalEntryColumns } from "./journal-entry-columns"
import { JournalEntryMobileCard } from "./journal-entry-mobile-card"

const SCOPES: readonly JournalEntryScope[] = [
  "all",
  "DRAFT",
  "POSTED",
  "REVERSED",
]

type JournalEntryListProps = {
  orgId: string
  onViewEntry: (id: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Read-only (#1151): the only row action is View; there is no create, edit,
// post, reverse or delete control anywhere on this screen.
export function JournalEntryList({
  orgId,
  onViewEntry,
}: JournalEntryListProps) {
  const { t, i18n } = useTranslation("accounting")

  /* state */
  const [scope, setScope] = useState<JournalEntryScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { entries, total, isLoading, isError, error, refetch } =
    useJournalEntryList(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })

  const { getStatusLabel } = useJournalEntryLabels()

  // No step-back effect: this list is read-only, rows never disappear under the
  // reader, and every filter/search change resets to the first page.

  /* row actions: view only, this screen never changes a journal */
  const getActions = useCallback(
    (item: JournalEntryListItemDto): RowAction[] => [
      {
        id: "view",
        label: t("journals.actions.view"),
        icon: <Eye className="size-4" />,
        onSelect: () => onViewEntry(item.id),
      },
    ],
    [t, onViewEntry]
  )

  /* columns + table */
  const columns = useMemo(
    () =>
      createJournalEntryColumns({
        copy: {
          entryNumber: t("journals.table.entryNumber"),
          date: t("fields.date"),
          description: t("fields.description"),
          status: t("journals.table.status"),
          amount: t("journals.table.amount"),
          actions: t("journals.table.actions"),
          actionsFor: (entryNumber) =>
            t("journals.table.actionsFor", { name: entryNumber }),
          getStatusLabel,
          locale: i18n.language,
        },
        getActions,
      }),
    [t, i18n.language, getActions, getStatusLabel]
  )

  const table = useDataTable<JournalEntryListItemDto>({
    data: entries,
    columns,
    getRowId: (row) => row.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })

  const paginationProps = getTablePaginationProps(table)

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("journals.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("journals.description")}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("journals.readOnlyNote")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("journals.tabs.aria")}
        value={scope}
        onValueChange={(val) => {
          const next = SCOPES.find((s) => s === val)
          if (!next) return
          setScope(next)
          resetPage()
        }}
        tabs={SCOPES.map((item) => ({
          value: item,
          label: item === "all" ? t("journals.tabs.all") : getStatusLabel(item),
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
            placeholder={t("journals.search.placeholder")}
            clearLabel={t("journals.search.clear")}
          />
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}
        errorState={
          // A failed or refused fetch is not "no journals yet": a 403 says access is
          // refused, a failure offers a retry. Neither reads as an empty list.
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="journal-entry-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="journal-entry-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(row) => onViewEntry(row.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("journals.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("journals.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <JournalEntryMobileCard
            entry={row.original}
            copy={{
              dateLabel: t("fields.date"),
              amountLabel: t("journals.table.amount"),
              locale: i18n.language,
              getStatusLabel,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("journals.table.actionsFor", {
              name: row.original.entryNumber,
            })}
            onClick={() => onViewEntry(row.original.id)}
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
    </div>
  )
}
