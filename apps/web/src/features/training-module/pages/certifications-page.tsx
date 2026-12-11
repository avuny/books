
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import {
  CertificationList,
  CertificationRemindersList,
  ExpiringCertificationsList,
  MyCertificatesList,
} from "../list/index.js"

export type CertificationsPageProps = {
  orgId: string
  /** The route decides how to navigate to the certification page. */
  onViewCertification: (certificationId: string) => void
}

type CertificationsTab = "all" | "myCertificates" | "expiring" | "reminders"

/**
 * Certifications home (`/hr/certifications`, D-TRN-1): every
 * certification, with my certificates (own scope, D-TRN-8), expiring
 * soon (AC2) and in-app reminders (AC3) as tabs.
 */
export function CertificationsPage({
  orgId,
  onViewCertification,
}: CertificationsPageProps) {
  const { t } = useTranslation("training")
  const [tab, setTab] = useState<CertificationsTab>("all")

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("tabs.certifications.aria")}
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["all", t("tabs.certifications.all")],
            ["myCertificates", t("tabs.certifications.myCertificates")],
            ["expiring", t("tabs.certifications.expiring")],
            ["reminders", t("tabs.certifications.reminders")],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "all" ? (
        <CertificationList
          orgId={orgId}
          onViewCertification={onViewCertification}
        />
      ) : tab === "myCertificates" ? (
        <MyCertificatesList
          orgId={orgId}
          onViewCertification={onViewCertification}
        />
      ) : tab === "expiring" ? (
        <ExpiringCertificationsList
          orgId={orgId}
          onViewCertification={onViewCertification}
        />
      ) : (
        <CertificationRemindersList orgId={orgId} />
      )}
    </div>
  )
}
