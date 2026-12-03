import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { LeaveApprovalsInbox } from "../approvals/index.js"
import { LeaveBalanceStatement } from "../balances/index.js"
import { TeamCalendar } from "../calendar/index.js"
import { LeaveRequestList } from "../list/index.js"
import { MyLeave } from "../my-leave/index.js"

export type LeaveTab =
  | "requests"
  | "myLeave"
  | "approvals"
  | "calendar"
  | "balances"

const TABS: readonly LeaveTab[] = [
  "requests",
  "myLeave",
  "approvals",
  "calendar",
  "balances",
]

export type LeavePageProps = {
  orgId: string
  /** The route decides how to navigate to the request page. */
  onViewRequest: (leaveRequestId: string) => void
}

/**
 * Leave home (`/hr/leave`, NAV.md §2): requests, my leave, approvals
 * inbox, team calendar and balance statement as tabs of one page — the
 * five SPEC §7 screens. The leave-types screen lives on its own route
 * (`/hr/leave-types`).
 */
export function LeavePage({ orgId, onViewRequest }: LeavePageProps) {
  const { t } = useTranslation("leave")
  const [tab, setTab] = useState<LeaveTab>("requests")

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={t("page.tabs.aria")} className="flex flex-wrap gap-1">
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

      {tab === "requests" ? (
        <LeaveRequestList
          orgId={orgId}
          onViewRequest={onViewRequest}
        />
      ) : tab === "myLeave" ? (
        <MyLeave orgId={orgId} onViewRequest={onViewRequest} />
      ) : tab === "approvals" ? (
        <LeaveApprovalsInbox orgId={orgId} onViewRequest={onViewRequest} />
      ) : tab === "calendar" ? (
        <TeamCalendar orgId={orgId} onViewRequest={onViewRequest} />
      ) : (
        <LeaveBalanceStatement orgId={orgId} />
      )}
    </div>
  )
}
