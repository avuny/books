import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useDecideProfileChangeRequestMutation,
  useProfileChangeRequestQuery,
  useSelfServiceAbilities,
} from "../self-service-api.js"
import { ProfileChangeRequestDetailView } from "./profile-change-request-detail-view.js"

export type ProfileChangeRequestDetailProps = {
  orgId: string
  profileChangeRequestId: string
  /** The route decides how to navigate back to /me. */
  onBack: () => void
}

// Container: useTranslation, API, and navigation only. The decide
// buttons render only for HR roles holding `decide:hr-self`; the
// server still refuses self-decision (H12) and already-decided
// requests, and the refusal is shown in the `role="alert"` paragraph.
export function ProfileChangeRequestDetail({
  orgId,
  profileChangeRequestId,
  onBack,
}: ProfileChangeRequestDetailProps) {
  const { t, i18n } = useTranslation("self-service")
  const [decideError, setDecideError] = useState<string | null>(null)
  const query = useProfileChangeRequestQuery(orgId, profileChangeRequestId)
  const abilities = useSelfServiceAbilities(orgId)
  const decideMutation = useDecideProfileChangeRequestMutation(orgId)

  const handleDecide = async (
    decision: "APPROVED" | "REJECTED",
    note: string,
  ) => {
    setDecideError(null)
    try {
      await decideMutation.mutateAsync({
        orgId,
        id: profileChangeRequestId,
        // Contracts `DecideProfileChangeRequestInput` carries the note
        // as `note` (not `decisionNote`).
        data: { decision, note: note || null },
      })
    } catch (e) {
      setDecideError(parseApiError(e).message ?? t("errors.generic"))
    }
  }

  if (query.isLoading) {
    return (
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t("common.loading")}
      </p>
    )
  }

  if (query.isError || !query.request) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="text-sm text-destructive">
          {query.isError
            ? (parseApiError(query.error).message ?? t("errors.generic"))
            : t("errors.notFound")}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-medium text-primary underline underline-offset-2"
        >
          {t("changeRequests.detail.back")}
        </button>
      </div>
    )
  }

  return (
    <ProfileChangeRequestDetailView
      copy={{
        title: t("changeRequests.detail.title"),
        fields: {
          field: t("changeRequests.fields.field"),
          proposedValue: t("changeRequests.fields.proposedValue"),
          status: t("changeRequests.fields.status"),
          requestedBy: t("changeRequests.fields.requestedBy"),
          decidedBy: t("changeRequests.fields.decidedBy"),
          decidedAt: t("changeRequests.fields.decidedAt"),
          decisionNote: t("changeRequests.fields.decisionNote"),
          createdAt: t("changeRequests.fields.createdAt"),
        },
        maskedValue: t("changeRequests.maskedValue"),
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
        decideTitle: t("changeRequests.decide.title"),
        decideDescription: t("changeRequests.decide.description"),
        noteLabel: t("changeRequests.decide.noteLabel"),
        notePlaceholder: t("changeRequests.decide.notePlaceholder"),
        approveLabel: t("changeRequests.decide.approveLabel"),
        rejectLabel: t("changeRequests.decide.rejectLabel"),
        decidingLabel: t("changeRequests.decide.decidingLabel"),
        backLabel: t("changeRequests.detail.back"),
      }}
      request={query.request}
      locale={i18n.language}
      canDecide={abilities.canDecideChangeRequest}
      isDeciding={decideMutation.isPending}
      decideErrorMessage={decideError}
      onDecide={handleDecide}
      onBack={onBack}
    />
  )
}
