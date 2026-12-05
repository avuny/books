import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useExpenseEmployeeBalanceQuery } from "../expenses-api.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import {
  ExpenseBalanceView,
  type ExpenseBalanceViewCopy,
} from "./expense-balance-view.js"

export type ExpenseBalanceStatementProps = {
  orgId: string
  /**
   * Employee the statement is for. There is no "mine" in v1: the API
   * has no endpoint that resolves the caller to their employee id, so
   * the statement always needs a concrete employee (picked here).
   */
  employeeId?: string
}

// Composition only: strings + API behavior wired into the pure view.
export function ExpenseBalanceStatement({
  orgId,
  employeeId,
}: ExpenseBalanceStatementProps) {
  const { t, i18n } = useTranslation("expenses")
  const [employeeInput, setEmployeeInput] = useState(employeeId ?? "")
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    employeeId ?? "",
  )
  const [asOfDate, setAsOfDate] = useState("")

  const balance = useExpenseEmployeeBalanceQuery(orgId, {
    employeeId: selectedEmployeeId || null,
    asOfDate: asOfDate || undefined,
  })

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

  const copy: ExpenseBalanceViewCopy = useMemo(
    () => ({
      title: t("balance.title"),
      description: t("balance.description"),
      rows: {
        openClaims: t("balance.rows.openClaims"),
        unreimbursedApproved: t("balance.rows.unreimbursedApproved"),
        openAdvances: t("balance.rows.openAdvances"),
        openLoans: t("balance.rows.openLoans"),
      },
      asOfLabel: t("balance.asOf"),
      emptyTitle: t("balance.empty.title"),
      emptyDescription: t("balance.empty.description"),
    }),
    [t],
  )

  return (
    <ExpenseBalanceView
      copy={copy}
      balance={balance.balance}
      isLoading={balance.isLoading}
      errorMessage={
        balance.isError ? (parseApiError(balance.error).message ?? null) : null
      }
      formatMoney={formatMoney}
      formatDate={formatDate}
      headerActions={
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="expense-balance-employee"
              className="text-xs text-muted-foreground"
            >
              {t("balance.employee")}
            </label>
            <Input
              id="expense-balance-employee"
              value={employeeInput}
              onChange={(event) => setEmployeeInput(event.target.value)}
              placeholder={t("balance.employeePlaceholder")}
              className="w-[220px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="expense-balance-as-of"
              className="text-xs text-muted-foreground"
            >
              {t("balance.asOf")}
            </label>
            <Input
              id="expense-balance-as-of"
              type="date"
              value={asOfDate}
              onChange={(event) => setAsOfDate(event.target.value)}
              className="w-[180px]"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSelectedEmployeeId(employeeInput.trim())}
            disabled={employeeInput.trim() === ""}
          >
            {t("balance.show")}
          </Button>
        </div>
      }
    />
  )
}
