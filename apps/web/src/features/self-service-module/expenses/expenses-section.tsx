import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { SelfServiceSection } from "../components/index.js"
import { useSelfServiceExpensesQuery } from "../self-service-api.js"
import { ExpenseBalanceView } from "./expense-balance-view.js"
import { ExpenseClaimsView } from "./expense-claims-view.js"

export type ExpensesSectionProps = {
  orgId: string
  /** False when the home says this section is not present (owning module not effective) — renders nothing (R2). */
  present: boolean
  /** The route decides how to navigate to the full expenses page. */
  onViewInExpenses: () => void
}

// Container: useTranslation, API, and navigation only. Claims are
// read-only in /me (D-SS-5) — no create button here. A module-disabled
// error renders nothing (R2); any other error shows the section error
// state.
export function ExpensesSection({
  orgId,
  present,
  onViewInExpenses,
}: ExpensesSectionProps) {
  const { t } = useTranslation("self-service")
  const query = useSelfServiceExpensesQuery(orgId)

  const errorCode = query.isError
    ? (parseApiError(query.error).code ?? "")
    : ""
  const moduleOff =
    errorCode === "HR_EXPENSE_CLAIM_MODULE_DISABLED" ||
    errorCode === "MODULE_NOT_ENABLED"
  const errorMessage = query.isError
    ? (parseApiError(query.error).message ?? t("errors.generic"))
    : null

  if (moduleOff) return null

  return (
    <SelfServiceSection
      copy={{
        title: t("sections.expenses.title"),
        description: t("sections.expenses.description"),
        loadingLabel: t("common.loading"),
      }}
      present={present}
      isLoading={query.isLoading}
      isError={query.isError}
      errorMessage={errorMessage}
      emptyMessage={null}
      onRetry={() => void query.refetch()}
      retryLabel={t("actions.retry")}
    >
      <h3 className="text-sm font-semibold text-foreground">
        {t("expenses.claimsTitle")}
      </h3>
      {query.claims.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("expenses.emptyClaims")}
        </p>
      ) : (
        <ExpenseClaimsView
          copy={{
            fields: {
              total: t("expenses.fields.total"),
              status: t("expenses.fields.status"),
              date: t("expenses.fields.date"),
            },
            statuses: {
              DRAFT: t("expenses.statuses.DRAFT"),
              SUBMITTED: t("expenses.statuses.SUBMITTED"),
              APPROVED: t("expenses.statuses.APPROVED"),
              REJECTED: t("expenses.statuses.REJECTED"),
              REIMBURSED: t("expenses.statuses.REIMBURSED"),
            },
          }}
          claims={query.claims}
        />
      )}
      <h3 className="text-sm font-semibold text-foreground">
        {t("expenses.balanceTitle")}
      </h3>
      <ExpenseBalanceView
        copy={{
          labels: {
            openClaims: t("expenses.balance.openClaims"),
            unreimbursedApproved: t("expenses.balance.unreimbursedApproved"),
            openAdvances: t("expenses.balance.openAdvances"),
            openLoans: t("expenses.balance.openLoans"),
          },
          empty: t("expenses.emptyBalance"),
        }}
        balance={query.balance}
      />
      <button
        type="button"
        onClick={onViewInExpenses}
        className="self-start text-sm font-medium text-foreground underline underline-offset-2"
      >
        {t("expenses.viewInExpenses")}
      </button>
    </SelfServiceSection>
  )
}
