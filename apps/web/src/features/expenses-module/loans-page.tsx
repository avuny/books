import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExpenseAdvanceList } from "./list/index.js"
import { ExpenseLoanList } from "./list/index.js"

export type LoansTab = "advances" | "loans" | "approvals"

const TABS: readonly LoansTab[] = ["advances", "loans", "approvals"]

export type LoansPageProps = {
  orgId: string
  /** The route decides how to navigate to the advance page. */
  onViewAdvance: (expenseAdvanceId: string) => void
  /** The route decides how to navigate to the loan page. */
  onViewLoan: (expenseLoanId: string) => void
}

/**
 * Advances and loans home (`/hr/loans`, registry §2): advances, loans
 * and an approvals inbox (submitted advances above submitted loans)
 * as tabs of one page. Claims live on their own page (`/hr/expenses`).
 */
export function LoansPage({
  orgId,
  onViewAdvance,
  onViewLoan,
}: LoansPageProps) {
  const { t } = useTranslation("expenses")
  const [tab, setTab] = useState<LoansTab>("advances")

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("loansPage.tabs.aria")}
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
            {t(`loansPage.tabs.${item}`)}
          </Button>
        ))}
      </div>

      {tab === "advances" ? (
        <ExpenseAdvanceList orgId={orgId} onViewAdvance={onViewAdvance} />
      ) : tab === "loans" ? (
        <ExpenseLoanList orgId={orgId} onViewLoan={onViewLoan} />
      ) : (
        <div className="flex flex-col gap-8">
          <ExpenseAdvanceList
            orgId={orgId}
            initialScope="SUBMITTED"
            title={t("approvals.advanceTitle")}
            description={t("approvals.advanceDescription")}
            emptyTitle={t("approvals.advanceEmpty.title")}
            emptyDescription={t("approvals.advanceEmpty.description")}
            onViewAdvance={onViewAdvance}
          />
          <ExpenseLoanList
            orgId={orgId}
            initialScope="SUBMITTED"
            title={t("approvals.loanTitle")}
            description={t("approvals.loanDescription")}
            emptyTitle={t("approvals.loanEmpty.title")}
            emptyDescription={t("approvals.loanEmpty.description")}
            onViewLoan={onViewLoan}
          />
        </div>
      )}
    </div>
  )
}
