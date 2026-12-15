import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import {
  Banknote,
  Check,
  Eye,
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
  useCancelExpenseLoanMutation,
  useApproverNames,
  useEmployeeNames,
  useExpenseAbilities,
  useExpenseLoanListQuery,
  useSubmitExpenseLoanMutation,
} from "../expenses-api.js"
import {
  DecideExpenseDialog,
  DisburseExpenseLoanDialog,
  ExpenseLoanButton,
  UpdateExpenseLoanDialog,
} from "../forms/index.js"
import { formatApproverName } from "../lib/approver-name.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { allowedExpenseLoanActions } from "../lib/expenses-transitions.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import { EXPENSE_LOAN_STATUSES } from "../types.js"
import type {
  ExpenseLoanDto,
  ExpenseLoanScope,
  ExpenseLoanStatus,
} from "../types.js"
import {
  createExpenseLoanColumns,
  type ExpenseLoanColumnsCopy,
} from "./expense-loan-columns.js"
import { ExpenseLoanMobileCard } from "./expense-loan-mobile-card.js"

const SCOPES: readonly ExpenseLoanScope[] = ["all", ...EXPENSE_LOAN_STATUSES]

export type ExpenseLoanListProps = {
  orgId: string
  /** The route decides how to navigate to the loan page. */
  onViewLoan: (expenseLoanId: string) => void
  /** Override the heading (the approvals inbox reuses this list). */
  title?: string
  description?: string
  /** Override the empty state (the approvals inbox reuses this list). */
  emptyTitle?: string
  emptyDescription?: string
  /** Status tab the list opens on. */
  initialScope?: ExpenseLoanScope
  /** When set, the list is locked to one employee (my claims). */
  employeeIdFilter?: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ExpenseLoanList({
  orgId,
  onViewLoan,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
  employeeIdFilter,
}: ExpenseLoanListProps) {
  const { t, i18n } = useTranslation("expenses")

  /* state */
  const [scope, setScope] = useState<ExpenseLoanScope>(initialScope)
  const [search, setSearch] = useState("")
  const [employeeId, setEmployeeId] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [loanToEdit, setLoanToEdit] = useState<ExpenseLoanDto | null>(null)
  const [loanToCancel, setLoanToCancel] = useState<ExpenseLoanDto | null>(null)
  const [loanToSubmit, setLoanToSubmit] = useState<ExpenseLoanDto | null>(null)
  const [loanToDecide, setLoanToDecide] = useState<{
    loan: ExpenseLoanDto
    decision: "APPROVED" | "REJECTED"
  } | null>(null)
  const [loanToDisburse, setLoanToDisburse] =
    useState<ExpenseLoanDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { loans, total, isLoading, isError, error, refetch } =
    useExpenseLoanListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      employeeId: employeeIdFilter ?? (employeeId.trim() || undefined),
    })
  const abilities = useExpenseAbilities(orgId)
  const { getLoanStatusLabel } = useExpenseLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getApproverName } = useApproverNames(orgId)
  const cancelMutation = useCancelExpenseLoanMutation(orgId)
  const submitMutation = useSubmitExpenseLoanMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && loans.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, loans.length, pagination.pageIndex])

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

  const describeLoan = useCallback(
    (loan: ExpenseLoanDto) =>
      getEmployeeName(loan.employeeId) ?? loan.employeeId,
    [getEmployeeName],
  )

  /* row actions: view → submit / edit → approve / reject → disburse → cancel (no delete: D-EXP-1) */
  const getActions = useCallback(
    (loan: ExpenseLoanDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewLoan(loan.id),
        },
      ]
      const allowed = allowedExpenseLoanActions(loan.status)
      if (abilities.canUpdateLoan && allowed.canSubmit) {
        actions.push({
          id: "submit",
          label: t("actions.submit"),
          icon: <Send className="size-4" aria-hidden />,
          onSelect: () => setLoanToSubmit(loan),
        })
      }
      if (abilities.canUpdateLoan && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setLoanToEdit(loan),
        })
      }
      if (abilities.canApproveLoan && allowed.canApprove) {
        actions.push({
          id: "approve",
          label: t("actions.approve"),
          icon: <Check className="size-4" aria-hidden />,
          onSelect: () => setLoanToDecide({ loan, decision: "APPROVED" }),
        })
        actions.push({
          id: "reject",
          label: t("actions.reject"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setLoanToDecide({ loan, decision: "REJECTED" }),
        })
      }
      if (abilities.canUpdateLoan && allowed.canDisburse) {
        actions.push({
          id: "disburse",
          label: t("actions.disburse"),
          icon: <Banknote className="size-4" aria-hidden />,
          onSelect: () => setLoanToDisburse(loan),
        })
      }
      if (abilities.canUpdateLoan && allowed.canCancel) {
        actions.push({
          id: "cancel",
          label: t("actions.cancel"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setLoanToCancel(loan),
        })
      }
      return actions
    },
    [
      t,
      onViewLoan,
      abilities.canUpdateLoan,
      abilities.canApproveLoan,
    ],
  )

  /* columns + table */
  const columnsCopy: ExpenseLoanColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      principal: t("table.principal"),
      outstanding: t("table.outstanding"),
      installments: t("table.installments"),
      status: t("table.status"),
      decidedBy: t("table.decidedBy"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getLoanStatusLabel,
      formatDate,
      formatMoney,
      getEmployeeName,
      unknownEmployee: t("table.unknownEmployee"),
      formatApprover,
    }),
    [t, getLoanStatusLabel, formatDate, formatMoney, getEmployeeName, formatApprover],
  )

  const columns = useMemo(
    () => createExpenseLoanColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ExpenseLoanDto>({
    data: loans,
    columns,
    getRowId: (loan) => loan.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setLoanToCancel(null)
    setLoanToSubmit(null)
    setActionError(null)
  }

  const handleSubmit = async () => {
    if (!loanToSubmit) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({
        orgId,
        expenseLoanId: loanToSubmit.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!loanToCancel) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        expenseLoanId: loanToCancel.id,
        data: {},
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const confirmLoan = loanToCancel ?? loanToSubmit
  const confirmKind = loanToCancel ? "cancel" : loanToSubmit ? "submit" : null
  const confirmPending = cancelMutation.isPending || submitMutation.isPending

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("loan.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("loan.list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("loan.list.tabs.aria")}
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
              ? t("loan.list.tabs.all")
              : t(`loan.list.tabs.${item as ExpenseLoanStatus}`),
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
            placeholder={t("loan.list.search.placeholder")}
            clearLabel={t("loan.list.search.clear")}
          />
        }
        actions={
          abilities.canCreateLoan ? <ExpenseLoanButton orgId={orgId} /> : null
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
            placeholder={t("loan.list.filters.employeePlaceholder")}
            aria-label={t("loan.list.filters.employee")}
            className="w-[220px]"
          />
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
            >
              {t("loan.list.filters.clear")}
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
            testId="expense-loan-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="expense-loan-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(loan) => onViewLoan(loan.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("loan.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("loan.empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <ExpenseLoanMobileCard
            loan={row.original}
            copy={{
              principalLabel: t("table.principal"),
              outstandingLabel: t("table.outstanding"),
              installmentsLabel: t("table.installments"),
              decidedByLabel: t("table.decidedBy"),
              createdLabel: t("table.created"),
              getLoanStatusLabel,
              formatDate,
              formatMoney,
              getEmployeeName,
              unknownEmployee: t("table.unknownEmployee"),
              formatApprover,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor").replace(
              "{name}",
              describeLoan(row.original),
            )}
            onClick={() => onViewLoan(row.original.id)}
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

      {loanToEdit ? (
        <UpdateExpenseLoanDialog
          orgId={orgId}
          loan={loanToEdit}
          open
          onOpenChange={(open) => {
            if (!open) setLoanToEdit(null)
          }}
        />
      ) : null}

      {loanToDecide ? (
        <DecideExpenseDialog
          orgId={orgId}
          kind="loan"
          documentId={loanToDecide.loan.id}
          decision={loanToDecide.decision}
          open
          onOpenChange={(open) => {
            if (!open) setLoanToDecide(null)
          }}
        />
      ) : null}

      {loanToDisburse ? (
        <DisburseExpenseLoanDialog
          orgId={orgId}
          expenseLoanId={loanToDisburse.id}
          open
          onOpenChange={(open) => {
            if (!open) setLoanToDisburse(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmLoan !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={
          confirmKind === "cancel"
            ? t("loan.cancel.title")
            : t("loan.submit.title")
        }
        description={
          actionError ??
          (confirmKind === "cancel"
            ? t("loan.cancel.description").replace(
                "{name}",
                confirmLoan ? describeLoan(confirmLoan) : "",
              )
            : t("loan.submit.description").replace(
                "{name}",
                confirmLoan ? describeLoan(confirmLoan) : "",
              ))
        }
        confirmLabel={
          confirmKind === "cancel"
            ? t("loan.cancel.submitLabel")
            : t("loan.submit.submitLabel")
        }
        cancelLabel={t("actions.cancel")}
        isLoading={confirmPending}
        onConfirm={confirmKind === "cancel" ? handleCancel : handleSubmit}
      />
    </div>
  )
}
