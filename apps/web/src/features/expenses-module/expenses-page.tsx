import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExpenseApprovalsInbox } from "./approvals/index.js"
import { ExpenseBalanceStatement } from "./balances/index.js"
import { ExpenseCategoryList } from "./list/index.js"
import { ExpenseClaimList } from "./list/index.js"
import { MyClaims } from "./my-claims/index.js"

export type ExpensesTab =
  | "claims"
  | "myClaims"
  | "approvals"
  | "categories"
  | "balances"

const TABS: readonly ExpensesTab[] = [
  "claims",
  "myClaims",
  "approvals",
  "categories",
  "balances",
]

export type ExpensesPageProps = {
  orgId: string
  /** The route decides how to navigate to the claim page. */
  onViewClaim: (expenseClaimId: string) => void
  /** The route decides how to navigate to the advance page. */
  onViewAdvance: (expenseAdvanceId: string) => void
  /** The route decides how to navigate to the loan page. */
  onViewLoan: (expenseLoanId: string) => void
}

/**
 * Expenses home (`/hr/expenses`, registry §2): claims, my claims,
 * approvals inbox, categories and balance statement as tabs of one
 * page. Advances and loans live on their own page (`/hr/loans`).
 */
export function ExpensesPage({
  orgId,
  onViewClaim,
  onViewAdvance,
  onViewLoan,
}: ExpensesPageProps) {
  const { t } = useTranslation("expenses")
  const [tab, setTab] = useState<ExpensesTab>("claims")

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("page.tabs.aria")}
        className="flex flex-wrap gap-1"
      >
        {TABS.map((item) => (
          <Button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            variant={tab === item ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(item)}
          >
            {t(`page.tabs.${item}`)}
          </Button>
        ))}
      </div>

      {tab === "claims" ? (
        <ExpenseClaimList orgId={orgId} onViewClaim={onViewClaim} />
      ) : tab === "myClaims" ? (
        <MyClaims
          orgId={orgId}
          onViewClaim={onViewClaim}
          onViewAdvance={onViewAdvance}
          onViewLoan={onViewLoan}
        />
      ) : tab === "approvals" ? (
        <ExpenseApprovalsInbox orgId={orgId} onViewClaim={onViewClaim} />
      ) : tab === "categories" ? (
        <ExpenseCategoryList orgId={orgId} />
      ) : (
        <ExpenseBalanceStatement orgId={orgId} />
      )}
    </div>
  )
}
