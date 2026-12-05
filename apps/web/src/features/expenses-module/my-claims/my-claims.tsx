import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import { ExpenseBalanceStatement } from "../balances/index.js"
import { ExpenseAdvanceList } from "../list/expense-advance-list.js"
import { ExpenseClaimList } from "../list/expense-claim-list.js"
import { ExpenseLoanList } from "../list/expense-loan-list.js"

export type MyClaimsProps = {
  orgId: string
  /** The route decides how to navigate to the claim page. */
  onViewClaim: (expenseClaimId: string) => void
  /** The route decides how to navigate to the advance page. */
  onViewAdvance: (expenseAdvanceId: string) => void
  /** The route decides how to navigate to the loan page. */
  onViewLoan: (expenseLoanId: string) => void
}

/**
 * My claims page: the caller's own claims, advances and loans above
 * their own balance statement. There is no "mine" in v1 — the API has
 * no endpoint that resolves the caller to their employee id — so the
 * employee id is picked here (leave precedent) and every section is
 * locked to it.
 */
export function MyClaims({
  orgId,
  onViewClaim,
  onViewAdvance,
  onViewLoan,
}: MyClaimsProps) {
  const { t } = useTranslation("expenses")
  const [employeeInput, setEmployeeInput] = useState("")
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("")

  return (
    <div className="flex flex-col gap-8">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("myClaims.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("myClaims.description")}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="my-claims-employee"
            className="text-xs text-muted-foreground"
          >
            {t("myClaims.employee")}
          </label>
          <Input
            id="my-claims-employee"
            value={employeeInput}
            onChange={(event) => setEmployeeInput(event.target.value)}
            placeholder={t("myClaims.employeePlaceholder")}
            className="w-[220px]"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setSelectedEmployeeId(employeeInput.trim())}
          disabled={employeeInput.trim() === ""}
        >
          {t("myClaims.show")}
        </Button>
      </div>

      {selectedEmployeeId ? (
        <>
          <ExpenseClaimList
            orgId={orgId}
            employeeIdFilter={selectedEmployeeId}
            onViewClaim={onViewClaim}
          />
          <ExpenseAdvanceList
            orgId={orgId}
            employeeIdFilter={selectedEmployeeId}
            onViewAdvance={onViewAdvance}
          />
          <ExpenseLoanList
            orgId={orgId}
            employeeIdFilter={selectedEmployeeId}
            onViewLoan={onViewLoan}
          />
          <ExpenseBalanceStatement
            orgId={orgId}
            employeeId={selectedEmployeeId}
          />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("myClaims.empty")}
        </p>
      )}
    </div>
  )
}
