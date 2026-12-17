import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { SelfServiceSection } from "../components/index.js"
import { useSelfServiceProfileQuery } from "../self-service-api.js"
import { ProfileView } from "./profile-view.js"

export type ProfileSectionProps = {
  orgId: string
  /** False when the home says this section is not present (owning module not effective) — renders nothing (R2). */
  present: boolean
}

// Container: useTranslation, API, and error mapping only.
export function ProfileSection({ orgId, present }: ProfileSectionProps) {
  const { t, i18n } = useTranslation("self-service")
  const query = useSelfServiceProfileQuery(orgId)
  const errorMessage = query.isError
    ? (parseApiError(query.error).message ?? t("errors.generic"))
    : null

  return (
    <SelfServiceSection
      copy={{
        title: t("sections.profile.title"),
        description: t("sections.profile.description"),
        loadingLabel: t("common.loading"),
      }}
      present={present}
      isLoading={query.isLoading}
      isError={query.isError}
      errorMessage={errorMessage}
      emptyMessage={query.profile ? null : t("profile.empty")}
      onRetry={() => void query.refetch()}
      retryLabel={t("actions.retry")}
    >
      {query.profile ? (
        <ProfileView
          copy={{
            fields: {
              code: t("profile.fields.code"),
              name: t("profile.fields.name"),
              hireDate: t("profile.fields.hireDate"),
              status: t("profile.fields.status"),
            },
            statuses: {
              ACTIVE: t("profile.statuses.ACTIVE"),
              INACTIVE: t("profile.statuses.INACTIVE"),
            },
            empty: t("profile.empty"),
          }}
          profile={query.profile}
          locale={i18n.language}
        />
      ) : null}
    </SelfServiceSection>
  )
}
