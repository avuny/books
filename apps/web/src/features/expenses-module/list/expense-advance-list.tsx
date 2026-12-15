import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import {
  Banknote,
  Check,
  Eye,
  HandCoins,
  Pencil,
  Send,
  X,
} from "lucide-react"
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

import {
  useCancelExpenseAdvanceMutation,
  useApproverNames,
  useEmployeeNames,
  useExpenseAbilities,
  useExpenseAdvanceListQuery,
  useSubmitExpenseAdvanceMutation,
} from "../expenses-api.js"
import {
  DecideExpenseDialog,
  ExpenseAdvanceButton,
  GiveExpenseAdvanceDialog,
  RecoverExpenseAdvanceDialog,
  SettleExpenseAdvanceDialog,
  UpdateExpenseAdvanceDialog,
} from "../forms/index.js"
import { formatApproverName } from "../lib/approver-name.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { allowedExpenseAdvanceActions } from "../lib/expenses-transitions.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import { EXPENSE_ADVANCE_STATUSES } from "../types.js"
import type {
  ExpenseAdvanceDto,
  ExpenseAdvanceScope,
  ExpenseAdvanceStatus,
} from "../types.js"
import {
  createExpenseAdvanceColumns,
  type ExpenseAdvanceColumnsCopy,
} from "./expense-advance-columns.js"
import { ExpenseAdvanceMobileCard } from "./expense-advance-mobile-card.js"

const SCOPES: readonly ExpenseAdvanceScope[] = [
  "all",
  ...EXPENSE_ADVANCE_STATUSES,
]

export type ExpenseAdvanceListProps = {
  orgId: string
  /** The route decides how to navigate to the advance page. */
  onViewAdvance: (expenseAdvanceId: string) => void
  /** Override the heading (the approvals inbox reuses this list). */
  title?: string
  description?: string
  /** Override the empty state (the approvals inbox reuses this list). */
  emptyTitle?: string
  emptyDescription?: string
  /** Status tab the list opens on. */
  initialScope?: ExpenseAdvanceScope
  /** When set, the list is locked to one employee (my claims). */
  employeeIdFilter?: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ExpenseAdvanceList({
  orgId,
  onViewAdvance,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
  employeeIdFilter,
}: ExpenseAdvanceListProps) {
  const { t, i18n } = useTranslation("expenses")

  /* state */
  const [scope, setScope] = useState<ExpenseAdvanceScope>(initialScope)
  const [search, setSearch] = useState("")
  const [employeeId, setEmployeeId] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [advanceToEdit, setAdvanceToEdit] =
    useState<ExpenseAdvanceDto | null>(null)
  const [advanceToCancel, setAdvanceToCancel] =
    useState<ExpenseAdvanceDto | null>(null)
  const [advanceToSubmit, setAdvanceToSubmit] =
    useState<ExpenseAdvanceDto | null>(null)
  const [advanceToDecide, setAdvanceToDecide] = useState<{
    advance: ExpenseAdvanceDto
    decision: "APPROVED" | "REJECTED"
  } | null>(null)
  const [advanceToGive, setAdvanceToGive] =
    useState<ExpenseAdvanceDto | null>(null)
  const [advanceToSettle, setAdvanceToSettle] =
    useState<ExpenseAdvanceDto | null>(null)
  const [advanceToRecover, setAdvanceToRecover] =
    useState<ExpenseAdvanceDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { advances, total, isLoading, isError, error, refetch } =
    useExpenseAdvanceListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      employeeId: employeeIdFilter ?? (employeeId.trim() || undefined),
    })
  const abilities = useExpenseAbilities(orgId)
  const { getAdvanceStatusLabel } = useExpenseLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getApproverName } = useApproverNames(orgId)
  const cancelMutation = useCancelExpenseAdvanceMutation(orgId)
  const submitMutation = useSubmitExpenseAdvanceMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && advances.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, advances.length, pagination.pageIndex])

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

  const formatMoney = useCallback(
    (amountMinor: string, currency: string) =>
      formatMinorAmount(amountMinor, currency),
    [],
  )

  const hasActiveFilters = employeeIdFilter === undefined && employeeId !== ""
  const clearFilters = useCallback(() => {
    setEmployeeId("")
    resetPage()
  }, [resetPage])

  // A decision shows the approver's permitted display name, a localized
  // fallback when that name is not resolvable, and the empty placeholder
  // before a decision. The raw user id never reaches the list (#1610).
  const formatApprover = useCallback(
    (decidedBy: string | null) =>
      formatApproverName(
        decidedBy,
        getApproverName,
        t("table.approverNameNotShown"),
      ),
    [getApproverName, t],
  )

  const describeAdvance = useCallback(
    (advance: ExpenseAdvanceDto) =>
      getEmployeeName(advance.employeeId) ?? advance.employeeId,
    [getEmployeeName],
  )

  /* row actions: view → submit / edit → approve / reject → give / settle / recover → cancel (no delete: D-EXP-1) */
  const getActions = useCallback(
    (advance: ExpenseAdvanceDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewAdvance(advance.id),
        },
      ]
      const allowed = allowedExpenseAdvanceActions(advance.status)
      if (abilities.canUpdateAdvance && allowed.canSubmit) {
        actions.push({
          id: "submit",
          label: t("actions.submit"),
          icon: <Send className="size-4" aria-hidden />,
          onSelect: () => setAdvanceToSubmit(advance),
        })
      }
      if (abilities.canUpdateAdvance && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setAdvanceToEdit(advance),
        })
      }
      if (abilities.canApproveAdvance && allowed.canApprove) {
        actions.push({
          id: "approve",
          label: t("actions.approve"),
          icon: <Check className="size-4" aria-hidden />,
          onSelect: () =>
            setAdvanceToDecide({ advance, decision: "APPROVED" }),
        })
        actions.push({
          id: "reject",
          label: t("actions.reject"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () =>
            setAdvanceToDecide({ advance, decision: "REJECTED" }),
        })
      }
      if (abilities.canUpdateAdvance && allowed.canGive) {
        actions.push({
          id: "give",
          label: t("actions.give"),
          icon: <HandCoins className="size-4" aria-hidden />,
          onSelect: () => setAdvanceToGive(advance),
        })
      }
      if (abilities.canUpdateAdvance && allowed.canSettle) {
        actions.push({
          id: "settle",
          label: t("actions.settle"),
          icon: <Banknote className="size-4" aria-hidden />,
          onSelect: () => setAdvanceToSettle(advance),
        })
      }
      if (abilities.canUpdateAdvance && allowed.canRecover) {
        actions.push({
          id: "recover",
          label: t("actions.recover"),
          icon: <Banknote className="size-4" aria-hidden />,
          onSelect: () => setAdvanceToRecover(advance),
        })
      }
      if (abilities.canUpdateAdvance && allowed.canCancel) {
        actions.push({
          id: "cancel",
          label: t("actions.cancel"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setAdvanceToCancel(advance),
        })
      }
      return actions
    },
    [
      t,
      onViewAdvance,
      abilities.canUpdateAdvance,
      abilities.canApproveAdvance,
    ],
  )

  /* columns + table */
  const columnsCopy: ExpenseAdvanceColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      amount: t("table.amount"),
      balance: t("table.balance"),
      status: t("table.status"),
      decidedBy: t("table.decidedBy"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getAdvanceStatusLabel,
      formatDate,
      formatMoney,
      getEmployeeName,
      unknownEmployee: t("table.unknownEmployee"),
      formatApprover,
    }),
    [t, getAdvanceStatusLabel, formatDate, formatMoney, getEmployeeName, formatApprover],
  )

  const columns = useMemo(
    () => createExpenseAdvanceColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ExpenseAdvanceDto>({
    data: advances,
    columns,
    getRowId: (advance) => advance.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setAdvanceToCancel(null)
    setAdvanceToSubmit(null)
    setActionError(null)
  }

  const handleSubmit = async () => {
    if (!advanceToSubmit) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({
        orgId,
        expenseAdvanceId: advanceToSubmit.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!advanceToCancel) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        expenseAdvanceId: advanceToCancel.id,
        data: {},
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const confirmAdvance = advanceToCancel ?? advanceToSubmit
  const confirmKind = advanceToCancel
    ? "cancel"
    : advanceToSubmit
      ? "submit"
      : null
  const confirmPending = cancelMutation.isPending || submitMutation.isPending

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("advance.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("advance.list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("advance.list.tabs.aria")}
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
              ? t("advance.list.tabs.all")
              : t(`advance.list.tabs.${item as ExpenseAdvanceStatus}`),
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
            placeholder={t("advance.list.search.placeholder")}
            clearLabel={t("advance.list.search.clear")}
          />
        }
        actions={
          abilities.canCreateAdvance ? (
            <ExpenseAdvanceButton orgId={orgId} />
          ) : null
        }
      />

      {employeeIdFilter === undefined ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={employeeId}
            onChange={(event) => {
              setEmployeeId(event.target.value)
              resetPage()
            }}
            placeholder={t("advance.list.filters.employeePlaceholder")}
            aria-label={t("advance.list.filters.employee")}
            className="w-[220px]"
          />
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
            >
              {t("advance.list.filters.clear")}
            </Button>
          ) : null}
        </div>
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
            testId="expense-advance-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="expense-advance-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(advance) => onViewAdvance(advance.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("advance.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("advance.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <ExpenseAdvanceMobileCard
            advance={row.original}
            copy={{
              amountLabel: t("table.amount"),
              balanceLabel: t("table.balance"),
              decidedByLabel: t("table.decidedBy"),
              createdLabel: t("table.created"),
              getAdvanceStatusLabel,
              formatDate,
              formatMoney,
              getEmployeeName,
              unknownEmployee: t("table.unknownEmployee"),
              formatApprover,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor").replace(
              "{name}",
              describeAdvance(row.original),
            )}
            onClick={() => onViewAdvance(row.original.id)}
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

      {advanceToEdit ? (
        <UpdateExpenseAdvanceDialog
          orgId={orgId}
          advance={advanceToEdit}
          open
          onOpenChange={(open) => {
            if (!open) setAdvanceToEdit(null)
          }}
        />
      ) : null}

      {advanceToDecide ? (
        <DecideExpenseDialog
          orgId={orgId}
          kind="advance"
          documentId={advanceToDecide.advance.id}
          decision={advanceToDecide.decision}
          open
          onOpenChange={(open) => {
            if (!open) setAdvanceToDecide(null)
          }}
        />
      ) : null}

      {advanceToGive ? (
        <GiveExpenseAdvanceDialog
          orgId={orgId}
          expenseAdvanceId={advanceToGive.id}
          open
          onOpenChange={(open) => {
            if (!open) setAdvanceToGive(null)
          }}
        />
      ) : null}

      {advanceToSettle ? (
        <SettleExpenseAdvanceDialog
          orgId={orgId}
          advance={advanceToSettle}
          open
          onOpenChange={(open) => {
            if (!open) setAdvanceToSettle(null)
          }}
        />
      ) : null}

      {advanceToRecover ? (
        <RecoverExpenseAdvanceDialog
          orgId={orgId}
          expenseAdvanceId={advanceToRecover.id}
          open
          onOpenChange={(open) => {
            if (!open) setAdvanceToRecover(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmAdvance !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={
          confirmKind === "cancel"
            ? t("advance.cancel.title")
            : t("advance.submit.title")
        }
        description={
          actionError ??
          (confirmKind === "cancel"
            ? t("advance.cancel.description").replace(
                "{name}",
                confirmAdvance ? describeAdvance(confirmAdvance) : "",
              )
            : t("advance.submit.description").replace(
                "{name}",
                confirmAdvance ? describeAdvance(confirmAdvance) : "",
              ))
        }
        confirmLabel={
          confirmKind === "cancel"
            ? t("advance.cancel.submitLabel")
            : t("advance.submit.submitLabel")
        }
        cancelLabel={t("actions.cancel")}
        isLoading={confirmPending}
        onConfirm={confirmKind === "cancel" ? handleCancel : handleSubmit}
      />
    </div>
  )
}
