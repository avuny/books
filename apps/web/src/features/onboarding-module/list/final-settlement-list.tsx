import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Trash2 } from "lucide-react"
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

import { canDeleteFinalSettlement } from "../lib/onboarding-transitions.js"
import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useDeleteFinalSettlementMutation,
  useFinalSettlementListQuery,
  useOnboardingAbilities,
} from "../onboarding-api.js"
import { FINAL_SETTLEMENT_STATUSES } from "../types.js"
import type {
  FinalSettlementListItemDto,
  FinalSettlementScope,
  FinalSettlementStatus,
} from "../types.js"
import { FinalSettlementButton } from "../forms/index.js"
import {
  createFinalSettlementColumns,
  type FinalSettlementColumnsCopy,
} from "./final-settlement-columns.js"

const SCOPES: readonly FinalSettlementScope[] = [
  "all",
  ...FINAL_SETTLEMENT_STATUSES,
]

export type FinalSettlementListProps = {
  orgId: string
  /** The route decides how to navigate to the settlement page. */
  onViewSettlement: (settlementId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: FinalSettlementScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function FinalSettlementList({
  orgId,
  onViewSettlement,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: FinalSettlementListProps) {
  const { t } = useTranslation("onboarding")

  /* state */
  const [scope, setScope] = useState<FinalSettlementScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [settlementToDelete, setSettlementToDelete] =
    useState<FinalSettlementListItemDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { settlements, total, isLoading, isError, error, refetch } =
    useFinalSettlementListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
    })
  const abilities = useOnboardingAbilities(orgId)
  const { getFinalSettlementStatusLabel, formatDate, formatMinorUnits } =
    useOnboardingLabels()
  const deleteMutation = useDeleteFinalSettlementMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && settlements.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, settlements.length, pagination.pageIndex])

  /* row actions: view → delete (DRAFT only) */
  const getActions = useCallback(
    (settlement: FinalSettlementListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewSettlement(settlement.id),
        },
      ]
      if (
        abilities.canDeleteSettlement &&
        canDeleteFinalSettlement(settlement.status)
      ) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setSettlementToDelete(settlement),
        })
      }
      return actions
    },
    [t, onViewSettlement, abilities.canDeleteSettlement],
  )

  /* columns + table */
  const columnsCopy: FinalSettlementColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      status: t("table.status"),
      net: t("finalSettlement.details.netTitle"),
      unrecovered: t("finalSettlement.details.unrecoveredTitle"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getFinalSettlementStatusLabel,
      formatDate,
      formatMinorUnits,
      unknownEmployee: t("table.unknownEmployee"),
    }),
    [t, getFinalSettlementStatusLabel, formatDate, formatMinorUnits],
  )

  const columns = useMemo(
    () => createFinalSettlementColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<FinalSettlementListItemDto>({
    data: settlements,
    columns,
    getRowId: (settlement) => settlement.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setSettlementToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!settlementToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        settlementId: settlementToDelete.id,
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
          {title ?? t("list.finalSettlements.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.finalSettlements.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.finalSettlements.tabs.aria")}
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
              ? t("list.finalSettlements.tabs.all")
              : t(
                  `list.finalSettlements.tabs.${item as FinalSettlementStatus}`,
                ),
        }))}
      />

      <DataTableToolbar
        actions={
          abilities.canCreateSettlement ? (
            <FinalSettlementButton orgId={orgId} />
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
            testId="final-settlement-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="final-settlement-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(settlement) => onViewSettlement(settlement.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("finalSettlement.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("finalSettlement.empty.description")}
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

      <ConfirmDialog
        open={settlementToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("finalSettlement.delete.title")}
        description={t("finalSettlement.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
