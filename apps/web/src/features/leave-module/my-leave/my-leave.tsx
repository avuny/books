import { useTranslation } from "react-i18next"

import { LeaveBalanceStatement } from "../balances/index.js"
import { LeaveRequestList } from "../list/index.js"

export type MyLeaveProps = {
  orgId: string
  /** The route decides how to navigate to the request page. */
  onViewRequest: (leaveRequestId: string) => void
}

/**
 * My leave page: the caller's own requests (SPEC §7) above their own
 * balance statement. One screen, two sections — no new API surface.
 */
export function MyLeave({ orgId, onViewRequest }: MyLeaveProps) {
  const { t } = useTranslation("leave")

  return (
    <div className="flex flex-col gap-8">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("myLeave.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("myLeave.description")}
        </p>
      </div>

      <LeaveRequestList
        orgId={orgId}
        onViewRequest={onViewRequest}
      />

      <LeaveBalanceStatement orgId={orgId} />
    </div>
  )
}
