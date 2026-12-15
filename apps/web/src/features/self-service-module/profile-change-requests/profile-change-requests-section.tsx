import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { SelfServiceSection } from "../components/index.js"
import {
  useProfileChangeRequestsQuery,
  useSelfServiceAbilities,
} from "../self-service-api.js"
import { CreateProfileChangeRequestDialog } from "./create-profile-change-request-dialog.js"
import { ProfileChangeRequestsView } from "./profile-change-requests-view.js"

export type ProfileChangeRequestsSectionProps = {
  orgId: string
  /** False when the home says this section is not present (owning module not effective) — renders nothing (R2). */
  present: boolean
  /** The route decides how to navigate to the change-request detail page. */
  onViewRequest: (profileChangeRequestId: string) => void
}

// Container: useTranslation, API, and navigation only.
export function ProfileChangeRequestsSection({
  orgId,
  present,
  onViewRequest,
}: ProfileChangeRequestsSectionProps) {
  const { t } = useTranslation("self-service")
  const [showForm, setShowForm] = useState(false)
  const query = useProfileChangeRequestsQuery(orgId)
  const abilities = useSelfServiceAbilities(orgId)
  const errorMessage = query.isError
    ? (parseApiError(query.error).message ?? t("errors.generic"))
    : null

  return (
    <SelfServiceSection
      copy={{
        title: t("sections.changeRequests.title"),
        description: t("sections.changeRequests.description"),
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
      {query.requests.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("changeRequests.empty")}
        </p>
      ) : (
        <ProfileChangeRequestsView
          copy={{
            fields: {
              field: t("changeRequests.fields.field"),
              proposedValue: t("changeRequests.fields.proposedValue"),
              status: t("changeRequests.fields.status"),
            },
            fieldLabels: {
              firstNameEn: t("changeRequests.fieldLabels.firstNameEn"),
              lastNameEn: t("changeRequests.fieldLabels.lastNameEn"),
              firstNameAr: t("changeRequests.fieldLabels.firstNameAr"),
              lastNameAr: t("changeRequests.fieldLabels.lastNameAr"),
              nationalId: t("changeRequests.fieldLabels.nationalId"),
              birthDate: t("changeRequests.fieldLabels.birthDate"),
            },
            statuses: {
              PENDING: t("changeRequests.statuses.PENDING"),
              APPROVED: t("changeRequests.statuses.APPROVED"),
              REJECTED: t("changeRequests.statuses.REJECTED"),
            },
            maskedValue: t("changeRequests.maskedValue"),
            viewLabel: t("actions.view"),
          }}
          requests={query.requests}
          onViewRequest={onViewRequest}
        />
      )}
      {abilities.canRequestChange ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowForm(true)}
          >
            {t("changeRequests.actions.create")}
          </Button>
          <CreateProfileChangeRequestDialog
            orgId={orgId}
            open={showForm}
            onOpenChange={setShowForm}
          />
        </>
      ) : null}
    </SelfServiceSection>
  )
}
