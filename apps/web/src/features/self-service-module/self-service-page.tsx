import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { AttendanceSection } from "./attendance/index.js"
import { ExpensesSection } from "./expenses/index.js"
import { SelfServiceHomeView } from "./home/index.js"
import { LeaveSection } from "./leave/index.js"
import { ProfileSection } from "./profile/index.js"
import { ProfileChangeRequestsSection } from "./profile-change-requests/index.js"
import { useSelfServiceHomeQuery } from "./self-service-api.js"

export type SelfServicePageProps = {
  orgId: string
  /** The route decides how to navigate to the change-request detail page. */
  onViewChangeRequest: (profileChangeRequestId: string) => void
  /** The route decides how to navigate to the full expenses page. */
  onViewInExpenses: () => void
}

/**
 * /me home (`/hr/me`, registry §2): profile, leave, attendance,
 * expenses and profile-change-request sections as cards of one
 * mobile-first page. A card renders NOTHING when its owning module is
 * not effective (home section null, R2) — never an error or a locked
 * card inside /me. Payslips and documents have NO card at all in v1:
 * payroll #469 is unmerged and the attachments module does not exist
 * (D-SS-5 — hidden means nothing rendered, no stub data).
 */
export function SelfServicePage({
  orgId,
  onViewChangeRequest,
  onViewInExpenses,
}: SelfServicePageProps) {
  const { t } = useTranslation("self-service")
  const query = useSelfServiceHomeQuery(orgId)

  if (query.isLoading) {
    return (
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t("page.loading")}
      </p>
    )
  }

  if (query.isError || !query.home) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="text-sm text-destructive">
          {query.isError
            ? (parseApiError(query.error).message ?? t("errors.generic"))
            : t("page.error")}
        </p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="text-sm font-medium text-primary underline underline-offset-2"
        >
          {t("page.retry")}
        </button>
      </div>
    )
  }

  const home = query.home
  return (
    <SelfServiceHomeView
      copy={{
        title: t("page.title"),
        description: t("page.description"),
        unlinkedTitle: t("page.unlinkedTitle"),
        unlinkedDescription: t("page.unlinkedDescription"),
      }}
      home={home}
      profile={
        <ProfileSection
          orgId={orgId}
          present={home.sections.includes("profile")}
        />
      }
      leave={
        <LeaveSection orgId={orgId} present={home.sections.includes("leave")} />
      }
      attendance={
        <AttendanceSection
          orgId={orgId}
          present={home.sections.includes("attendance")}
        />
      }
      expenses={
        <ExpensesSection
          orgId={orgId}
          present={home.sections.includes("expenses")}
          onViewInExpenses={onViewInExpenses}
        />
      }
      changeRequests={
        <ProfileChangeRequestsSection
          orgId={orgId}
          present={home.sections.includes("profile")}
          onViewRequest={onViewChangeRequest}
        />
      }
    />
  )
}
