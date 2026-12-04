import { useTranslation } from "react-i18next"

import { LeaveRequestList } from "../list/index.js"

export type LeaveApprovalsInboxProps = {
  orgId: string
  /** The route decides how to navigate to the request page. */
  onViewRequest: (leaveRequestId: string) => void
}

/**
 * Approvals inbox: pending requests the caller may decide (D-HR-7:
 * manager, then optional HR). It reuses the request list on the pending
 * tab; approve / reject actions are the list's own row actions, gated
 * by `approve:hr_leave_request`. Which requests appear is decided by
 * the server from the caller's grants (D-EMP-8) — there is no scope
 * query param.
 */
export function LeaveApprovalsInbox({
  orgId,
  onViewRequest,
}: LeaveApprovalsInboxProps) {
  const { t } = useTranslation("leave")

  return (
    <LeaveRequestList
      orgId={orgId}
      initialScope="PENDING"
      title={t("approvals.title")}
      description={t("approvals.description")}
      emptyTitle={t("approvals.empty.title")}
      emptyDescription={t("approvals.empty.description")}
      onViewRequest={onViewRequest}
    />
  )
}
