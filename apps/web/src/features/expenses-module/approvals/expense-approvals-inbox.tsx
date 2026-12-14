import { useTranslation } from "react-i18next"

import { ExpenseClaimList } from "../list/index.js"

export type ExpenseApprovalsInboxProps = {
  orgId: string
  /** The route decides how to navigate to the claim page. */
  onViewClaim: (expenseClaimId: string) => void
}

/**
 * Approvals inbox: submitted claims the caller may decide. It reuses
 * the claim list on the submitted tab; approve / reject actions are
 * the list's own row actions, gated by `approve:hr-expense-claim`.
 * Which claims appear is decided by the server from the caller's
 * grants — there is no approver query param.
 */
export function ExpenseApprovalsInbox({
  orgId,
  onViewClaim,
}: ExpenseApprovalsInboxProps) {
  const { t } = useTranslation("expenses")

  return (
    <ExpenseClaimList
      orgId={orgId}
      initialScope="SUBMITTED"
      title={t("approvals.title")}
      description={t("approvals.description")}
      emptyTitle={t("approvals.empty.title")}
      emptyDescription={t("approvals.empty.description")}
      onViewClaim={onViewClaim}
    />
  )
}
