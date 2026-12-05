import { formatMinorMoney } from "../lib/self-service-format.js"
import type { ExpenseEmployeeBalanceDto } from "../types.js"

export type ExpenseBalanceViewCopy = {
  labels: {
    openClaims: string
    unreimbursedApproved: string
    openAdvances: string
    openLoans: string
  }
  empty: string
}

export type ExpenseBalanceViewProps = {
  copy: ExpenseBalanceViewCopy
  balance: ExpenseEmployeeBalanceDto | null
}

// Pure view: copy + balance only. Money is integer minor-unit strings.
export function ExpenseBalanceView({ copy, balance }: ExpenseBalanceViewProps) {
  if (!balance) {
    return <p className="text-sm text-muted-foreground">{copy.empty}</p>
  }
  const rows: { label: string; minor: string }[] = [
    { label: copy.labels.openClaims, minor: balance.openClaimsMinor },
    {
      label: copy.labels.unreimbursedApproved,
      minor: balance.unreimbursedApprovedMinor,
    },
    { label: copy.labels.openAdvances, minor: balance.openAdvancesMinor },
    { label: copy.labels.openLoans, minor: balance.openLoansMinor },
  ]
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {rows.map((row) => (
        <li key={row.label} className="flex justify-between gap-4">
          <span className="text-muted-foreground">{row.label}</span>
          <span className="font-medium text-foreground">
            {formatMinorMoney(row.minor, balance.currency)}
          </span>
        </li>
      ))}
    </ul>
  )
}
