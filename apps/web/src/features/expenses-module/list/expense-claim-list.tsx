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
  useApproverNames,
  useCancelExpenseClaimMutation,
  useEmployeeNames,
  useExpenseAbilities,
  useExpenseClaimListQuery,
  useSubmitExpenseClaimMutation,
} from "../expenses-api.js"
import {
  DecideExpenseDialog,
  ExpenseClaimButton,
  ReimburseExpenseClaimDialog,
  UpdateExpenseClaimDialog,
} from "../forms/index.js"
import { formatApproverName } from "../lib/approver-name.js"
import { formatClaimEmployeeName } from "../lib/claim-employee-name.js"
import { allowedExpenseClaimActions } from "../lib/expenses-transitions.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import { EXPENSE_CLAIM_STATUSES } from "../types.js"
import type {
  ExpenseClaimDto,
  ExpenseClaimScope,
  ExpenseClaimStatus,
} from "../types.js"
import {
  createExpenseClaimColumns,
  type ExpenseClaimColumnsCopy,
} from "./expense-claim-columns.js"
import { ExpenseClaimMobileCard } from "./expense-claim-mobile-card.js"

const SCOPES: readonly ExpenseClaimScope[] = ["all", ...EXPENSE_CLAIM_STATUSES]

export type ExpenseClaimListProps = {
  orgId: string
  /** The route decides how to navigate to the claim page. */
  onViewClaim: (expenseClaimId: string) => void
  /** Override the heading (the approvals inbox reuses this list). */
  title?: string
  description?: string
  /** Override the empty state (the approvals inbox reuses this list). */
  emptyTitle?: string
  emptyDescription?: string
  /** Status tab the list opens on. */
  initialScope?: ExpenseClaimScope
  /** When set, the list is locked to one employee (my claims). */
  employeeIdFilter?: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ExpenseClaimList({
  orgId,
  onViewClaim,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
  employeeIdFilter,
}: ExpenseClaimListProps) {
  const { t, i18n } = useTranslation("expenses")

  /* state */
  const [scope, setScope] = useState<ExpenseClaimScope>(initialScope)
  const [search, setSearch] = useState("")
  const [employeeId, setEmployeeId] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [claimToEdit, setClaimToEdit] = useState<ExpenseClaimDto | null>(null)
  const [claimToCancel, setClaimToCancel] = useState<ExpenseClaimDto | null>(
    null,
  )
  const [claimToSubmit, setClaimToSubmit] = useState<ExpenseClaimDto | null>(
    null,
  )
  const [claimToDecide, setClaimToDecide] = useState<{
    claim: ExpenseClaimDto
    decision: "APPROVED" | "REJECTED"
  } | null>(null)
  const [claimToReimburse, setClaimToReimburse] =
    useState<ExpenseClaimDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { claims, total, isLoading, isError, error, refetch } =
    useExpenseClaimListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      employeeId: employeeIdFilter ?? (employeeId.trim() || undefined),
    })
  const abilities = useExpenseAbilities(orgId)
  const { getClaimStatusLabel } = useExpenseLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getApproverName } = useApproverNames(orgId)
  const cancelMutation = useCancelExpenseClaimMutation(orgId)
  const submitMutation = useSubmitExpenseClaimMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && claims.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, claims.length, pagination.pageIndex])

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

  // The name a claim is described by in labels and confirm copy: the
  // resolved employee name, or the localized fallback — never the raw
  // employee id (#1611).
  const describeClaim = useCallback(
    (claim: ExpenseClaimDto) =>
      formatClaimEmployeeName(
        claim.employeeId,
        getEmployeeName,
        t("table.unknownEmployee")
      ),
    [getEmployeeName, t]
  )

  // A decision shows the approver's permitted display name, a localized
  // fallback when that name is not resolvable, and the empty placeholder
  // before a decision. The raw user id never reaches the list (#1607).
  const formatApprover = useCallback(
    (decidedBy: string | null) =>
      formatApproverName(
        decidedBy,
        getApproverName,
        t("table.approverNameNotShown"),
      ),
    [getApproverName, t],
  )

  /* row actions: view → submit / edit → approve / reject → reimburse → cancel (no delete: D-EXP-1) */
  const getActions = useCallback(
    (claim: ExpenseClaimDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewClaim(claim.id),
        },
      ]
      const allowed = allowedExpenseClaimActions(claim.status)
      if ((abilities.canCreateClaim || abilities.canUpdateClaim) && allowed.canSubmit) {
        actions.push({
          id: "submit",
          label: t("actions.submit"),
          icon: <Send className="size-4" aria-hidden />,
          onSelect: () => setClaimToSubmit(claim),
        })
      }
      if (abilities.canUpdateClaim && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setClaimToEdit(claim),
        })
      }
      if (abilities.canApproveClaim && allowed.canApprove) {
        actions.push({
          id: "approve",
          label: t("actions.approve"),
          icon: <Check className="size-4" aria-hidden />,
          onSelect: () =>
            setClaimToDecide({ claim, decision: "APPROVED" }),
        })
        actions.push({
          id: "reject",
          label: t("actions.reject"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () =>
            setClaimToDecide({ claim, decision: "REJECTED" }),
        })
      }
      if (abilities.canReimburseClaim && allowed.canReimburse) {
        actions.push({
          id: "reimburse",
          label: t("actions.reimburse"),
          icon: <Banknote className="size-4" aria-hidden />,
          onSelect: () => setClaimToReimburse(claim),
        })
      }
      if ((abilities.canCreateClaim || abilities.canUpdateClaim) && allowed.canCancel) {
        actions.push({
          id: "cancel",
          label: t("actions.cancel"),
          icon: <X className="size-4" aria-hidden />,
          onSelect: () => setClaimToCancel(claim),
        })
      }
      return actions
    },
    [
      t,
      onViewClaim,
      abilities.canCreateClaim,
      abilities.canUpdateClaim,
      abilities.canApproveClaim,
      abilities.canReimburseClaim,
    ],
  )

  /* columns + table */
  const columnsCopy: ExpenseClaimColumnsCopy = useMemo(
    () => ({
      employee: t("table.employee"),
      total: t("table.total"),
      lines: t("table.lines"),
      status: t("table.status"),
      decidedBy: t("table.decidedBy"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getClaimStatusLabel,
      formatDate,
      formatMoney,
      getEmployeeName,
      unknownEmployee: t("table.unknownEmployee"),
      formatApprover,
    }),
    [
      t,
      getClaimStatusLabel,
      formatDate,
      formatMoney,
      getEmployeeName,
      formatApprover,
    ],
  )

  const columns = useMemo(
    () => createExpenseClaimColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<ExpenseClaimDto>({
    data: claims,
    columns,
    getRowId: (claim) => claim.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setClaimToCancel(null)
    setClaimToSubmit(null)
    setActionError(null)
  }

  const handleSubmit = async () => {
    if (!claimToSubmit) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({
        orgId,
        expenseClaimId: claimToSubmit.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!claimToCancel) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        expenseClaimId: claimToCancel.id,
        data: {},
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const confirmClaim = claimToCancel ?? claimToSubmit
  const confirmKind = claimToCancel
    ? "cancel"
    : claimToSubmit
      ? "submit"
      : null
  const confirmPending = cancelMutation.isPending || submitMutation.isPending

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.description")}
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
            item === "all"
              ? t("list.tabs.all")
              : t(`list.tabs.${item as ExpenseClaimStatus}`),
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
          abilities.canCreateClaim ? <ExpenseClaimButton orgId={orgId} /> : null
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
            placeholder={t("list.filters.employeePlaceholder")}
            aria-label={t("list.filters.employee")}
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
            testId="expense-claim-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="expense-claim-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(claim) => onViewClaim(claim.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <ExpenseClaimMobileCard
            claim={row.original}
            copy={{
              totalLabel: t("table.total"),
              linesLabel: t("table.lines"),
              decidedByLabel: t("table.decidedBy"),
              createdLabel: t("table.created"),
              getClaimStatusLabel,
              formatDate,
              formatMoney,
              getEmployeeName,
              unknownEmployee: t("table.unknownEmployee"),
              formatApprover,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor").replace(
              "{name}",
              describeClaim(row.original),
            )}
            onClick={() => onViewClaim(row.original.id)}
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

      {claimToEdit ? (
        <UpdateExpenseClaimDialog
          orgId={orgId}
          claim={claimToEdit}
          open
          onOpenChange={(open) => {
            if (!open) setClaimToEdit(null)
          }}
        />
      ) : null}

      {claimToDecide ? (
        <DecideExpenseDialog
          orgId={orgId}
          kind="claim"
          documentId={claimToDecide.claim.id}
          decision={claimToDecide.decision}
          open
          onOpenChange={(open) => {
            if (!open) setClaimToDecide(null)
          }}
        />
      ) : null}

      {claimToReimburse ? (
        <ReimburseExpenseClaimDialog
          orgId={orgId}
          expenseClaimId={claimToReimburse.id}
          open
          onOpenChange={(open) => {
            if (!open) setClaimToReimburse(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmClaim !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={
          confirmKind === "cancel" ? t("cancel.title") : t("submit.title")
        }
        description={
          actionError ??
          (confirmKind === "cancel"
            ? t("cancel.description").replace(
                "{name}",
                confirmClaim ? describeClaim(confirmClaim) : "",
              )
            : t("submit.description").replace(
                "{name}",
                confirmClaim ? describeClaim(confirmClaim) : "",
              ))
        }
        confirmLabel={
          confirmKind === "cancel"
            ? t("cancel.submitLabel")
            : t("submit.submitLabel")
        }
        cancelLabel={t("actions.cancel")}
        isLoading={confirmPending}
        onConfirm={confirmKind === "cancel" ? handleCancel : handleSubmit}
      />
    </div>
  )
}
