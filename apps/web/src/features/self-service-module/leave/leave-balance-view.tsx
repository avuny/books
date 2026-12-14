import { formatDaysHalfUnits } from "../lib/self-service-format.js"
import type { LeaveBalanceDto } from "../types.js"

export type LeaveBalanceViewCopy = {
  empty: string
}

export type LeaveBalanceViewProps = {
  copy: LeaveBalanceViewCopy
  balances: LeaveBalanceDto[]
  leaveTypeNames: Record<string, string>
}

// Pure view: copy + balances only. Balances are integer half-day units.
export function LeaveBalanceView({
  copy,
  balances,
  leaveTypeNames,
}: LeaveBalanceViewProps) {
  if (balances.length === 0) {
    return <p className="text-sm text-muted-foreground">{copy.empty}</p>
  }
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {balances.map((balance) => (
        <li key={balance.leaveTypeId} className="flex justify-between gap-4">
          <span className="text-muted-foreground">
            {leaveTypeNames[balance.leaveTypeId] ?? balance.leaveTypeId}
          </span>
          <span className="font-medium text-foreground">
            {formatDaysHalfUnits(balance.balanceHalfUnits)}
          </span>
        </li>
      ))}
    </ul>
  )
}
