import type { ReactNode } from "react"

import { Skeleton } from "@workspace/ui/components/skeleton"

import type { LeaveBalanceDto } from "../types.js"

export type LeaveBalanceViewCopy = {
  title: string
  description: string
  columns: {
    type: string
    accrued: string
    used: string
    balance: string
  }
  ledgerTitle: string
  /** Shown when the statement has no rows at all. */
  emptyTitle: string
  emptyDescription: string
  /** Shown when the ledger has no rows. */
  ledgerEmpty: string
  unknownType: string
  /** Per-row adjust action label. */
  adjustLabel: string
  /** Already-translated ledger entry-type label. */
  getLedgerKindLabel: (entryType: string) => string
}

export interface LeaveBalanceViewProps {
  copy: LeaveBalanceViewCopy
  balances: LeaveBalanceDto[]
  isLoading: boolean
  /** Already localized. Shown instead of the table when loading failed. */
  errorMessage?: string | null
  /** Already formatted for the current locale. */
  formatDays: (halfUnits: number) => string
  getLeaveTypeName: (leaveTypeId: string) => string | null
  /** Ledger rows for the selected employee, already loaded by the container. */
  ledgerEntries: {
    id: string
    entryType: string
    quantityHalfUnits: number
    reason: string
    createdAt: string
  }[]
  ledgerLoading: boolean
  ledgerError?: string | null
  formatLedgerDate: (iso: string) => string
  /** Usually the employee picker + adjust action; omit when not applicable. */
  headerActions?: ReactNode
  /** Per-row adjust action; omit when the caller may not adjust. */
  onAdjust?: (leaveTypeId: string) => void
}

// Pure view: already-localized copy only. The container owns the employee,
// the queries and the adjustment dialog.
export function LeaveBalanceView({
  copy,
  balances,
  isLoading,
  errorMessage,
  formatDays,
  getLeaveTypeName,
  ledgerEntries,
  ledgerLoading,
  ledgerError,
  formatLedgerDate,
  headerActions,
  onAdjust,
}: LeaveBalanceViewProps) {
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
      ) : balances.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {copy.emptyTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            {copy.emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-start text-muted-foreground">
                <th className="px-4 py-2 text-start font-medium">
                  {copy.columns.type}
                </th>
                <th className="px-4 py-2 text-end font-medium tabular-nums">
                  {copy.columns.accrued}
                </th>
                <th className="px-4 py-2 text-end font-medium tabular-nums">
                  {copy.columns.used}
                </th>
                <th className="px-4 py-2 text-end font-medium tabular-nums">
                  {copy.columns.balance}
                </th>
                {onAdjust ? (
                  <th className="px-4 py-2 text-end font-medium">
                    <span className="sr-only">{copy.adjustLabel}</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {balances.map((balance) => (
                <tr
                  key={`${balance.employeeId}-${balance.leaveTypeId}`}
                  className="border-b border-border last:border-0"
                >
                  <td className="px-4 py-2 font-medium text-foreground">
                    {getLeaveTypeName(balance.leaveTypeId) ??
                      copy.unknownType}
                  </td>
                  <td className="px-4 py-2 text-end text-muted-foreground tabular-nums">
                    {formatDays(balance.accruedHalfUnits)}
                  </td>
                  <td className="px-4 py-2 text-end text-muted-foreground tabular-nums">
                    {formatDays(balance.usedHalfUnits)}
                  </td>
                  <td className="px-4 py-2 text-end font-medium text-foreground tabular-nums">
                    {formatDays(balance.balanceHalfUnits)}
                  </td>
                  {onAdjust ? (
                    <td className="px-4 py-2 text-end">
                      <button
                        type="button"
                        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                        onClick={() => onAdjust(balance.leaveTypeId)}
                      >
                        {copy.adjustLabel}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="text-base font-semibold text-foreground">
        {copy.ledgerTitle}
      </h2>
      {ledgerError ? (
        <p role="alert" className="text-sm text-destructive">
          {ledgerError}
        </p>
      ) : ledgerLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : ledgerEntries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.ledgerEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ledgerEntries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {copy.getLedgerKindLabel(entry.entryType)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {entry.reason ?? "—"}
                </p>
              </div>
              <div className="text-end">
                <p className="text-sm font-medium text-foreground tabular-nums">
                  {formatDays(entry.quantityHalfUnits)}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {formatLedgerDate(entry.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
