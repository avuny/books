import { formatMinorMoney } from "../lib/self-service-format.js"
import type { ExpenseClaimDto } from "../types.js"

export type ExpenseClaimsViewCopy = {
  fields: {
    total: string
    status: string
    date: string
  }
  statuses: Record<string, string>
}

export type ExpenseClaimsViewProps = {
  copy: ExpenseClaimsViewCopy
  claims: ExpenseClaimDto[]
}

// Pure view: copy + claims only. Claims are read-only in /me (D-SS-5):
// creation stays in the expenses UI.
export function ExpenseClaimsView({ copy, claims }: ExpenseClaimsViewProps) {
  return (
    <ul className="flex flex-col gap-3">
      {claims.map((claim) => (
        <li
          key={claim.id}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-foreground">
              {formatMinorMoney(claim.totalAmountMinor, claim.currency)}
            </span>
            <span className="text-muted-foreground">
              {copy.statuses[claim.status] ?? claim.status}
            </span>
          </div>
          <p className="text-muted-foreground">
            {copy.fields.date}: {claim.createdAt.slice(0, 10)}
          </p>
        </li>
      ))}
    </ul>
  )
}
