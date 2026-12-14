import type { ReactNode } from "react"

import { Skeleton } from "@workspace/ui/components/skeleton"

import type { ExpenseEmployeeBalanceDto } from "../types.js"

export type ExpenseBalanceViewCopy = {
  title: string
  description: string
  rows: {
    openClaims: string
    unreimbursedApproved: string
    openAdvances: string
    openLoans: string
  }
  asOfLabel: string
  /** Shown when no employee has been picked yet. */
  emptyTitle: string
  emptyDescription: string
}

export interface ExpenseBalanceViewProps {
  copy: ExpenseBalanceViewCopy
  balance: ExpenseEmployeeBalanceDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the statement when loading failed. */
  errorMessage?: string | null
  /** Already formatted for the current locale. */
  formatMoney: (amountMinor: string, currency: string) => string
  formatDate: (iso: string) => string
  /** Usually the employee picker; omit when not applicable. */
  headerActions?: ReactNode
}

// Pure view: already-localized copy only. The container owns the
// employee, the as-of date and the query. There is no adjust action:
// expenses has no balance adjustment endpoint (unlike leave).
export function ExpenseBalanceView({
  copy,
  balance,
  isLoading,
  errorMessage,
  formatMoney,
  formatDate,
  headerActions,
}: ExpenseBalanceViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">
            {copy.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {copy.description}
          </p>
        </div>
        {headerActions}
      </div>

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : !balance ? (
        <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {copy.emptyTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            {copy.emptyDescription}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {copy.asOfLabel}: {formatDate(balance.asOfDate)}
          </p>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.rows.openClaims}
              </dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatMoney(balance.openClaimsMinor, balance.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.rows.unreimbursedApproved}
              </dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatMoney(
                  balance.unreimbursedApprovedMinor,
                  balance.currency,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.rows.openAdvances}
              </dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatMoney(balance.openAdvancesMinor, balance.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.rows.openLoans}
              </dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatMoney(balance.openLoansMinor, balance.currency)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  )
}
