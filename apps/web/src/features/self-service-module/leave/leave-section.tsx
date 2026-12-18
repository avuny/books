import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useListLeaveTypes } from "@/api"
import { SelfServiceSection } from "../components/index.js"
import { CreateSelfServiceLeaveRequestDialog } from "../forms/index.js"
import {
  useSelfServiceAbilities,
  useSelfServiceLeaveQuery,
} from "../self-service-api.js"
import { LeaveBalanceView } from "./leave-balance-view.js"
import { LeaveRequestsView } from "./leave-requests-view.js"

export type LeaveSectionProps = {
  orgId: string
  /** False when the home says this section is not present (owning module not effective) — renders nothing (R2). */
  present: boolean
}

// Container: useTranslation, API, and navigation-free composition only.
// A module-disabled error renders nothing (R2); any other error shows
// the section error state.
export function LeaveSection({ orgId, present }: LeaveSectionProps) {
  const { t, i18n } = useTranslation("self-service")
  const [showForm, setShowForm] = useState(false)
  const query = useSelfServiceLeaveQuery(orgId)
  const abilities = useSelfServiceAbilities(orgId)
  const typesQuery = useListLeaveTypes(orgId, {
    page: 1,
    pageSize: 100,
    status: "ACTIVE",
  })
  const leaveTypeNames = useMemo<Record<string, string>>(() => {
    const names: Record<string, string> = {}
    for (const type of typesQuery.data?.data.items ?? []) {
      names[type.id] = i18n.language.startsWith("ar")
        ? type.nameAr
        : type.nameEn
    }
    return names
  }, [typesQuery.data, i18n.language])

  const errorCode = query.isError
    ? (parseApiError(query.error).code ?? "")
    : ""
  const moduleOff =
    errorCode === "HR_LEAVE_REQUEST_MODULE_DISABLED" ||
    errorCode === "MODULE_NOT_ENABLED"
  const errorMessage = query.isError
    ? (parseApiError(query.error).message ?? t("errors.generic"))
    : null

  if (moduleOff) return null

  return (
    <SelfServiceSection
      copy={{
        title: t("sections.leave.title"),
        description: t("sections.leave.description"),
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
        {t("leave.requestsTitle")}
      </h3>
      {query.requests.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("leave.emptyRequests")}
        </p>
      ) : (
        <LeaveRequestsView
          copy={{
            fields: {
              leaveType: t("leave.fields.leaveType"),
              startDate: t("leave.fields.startDate"),
              endDate: t("leave.fields.endDate"),
              status: t("leave.fields.status"),
              days: t("leave.fields.days"),
              reason: t("leave.fields.reason"),
            },
            statuses: {
              DRAFT: t("leave.statuses.DRAFT"),
              SUBMITTED: t("leave.statuses.SUBMITTED"),
              APPROVED: t("leave.statuses.APPROVED"),
              REJECTED: t("leave.statuses.REJECTED"),
              CANCELLED: t("leave.statuses.CANCELLED"),
            },
          }}
          requests={query.requests}
          leaveTypeNames={leaveTypeNames}
          locale={i18n.language}
        />
      )}
      <h3 className="text-sm font-semibold text-foreground">
        {t("leave.balancesTitle")}
      </h3>
      <LeaveBalanceView
        copy={{ empty: t("leave.emptyBalances") }}
        balances={query.balances}
        leaveTypeNames={leaveTypeNames}
      />
      {abilities.canCreateLeaveRequest ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowForm(true)}
          >
            {t("leaveForm.title")}
          </Button>
          <CreateSelfServiceLeaveRequestDialog
            orgId={orgId}
            open={showForm}
            onOpenChange={setShowForm}
          />
        </>
      ) : null}
    </SelfServiceSection>
  )
}
