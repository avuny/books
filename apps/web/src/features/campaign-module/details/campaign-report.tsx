import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCampaignReport } from "../campaign-api.js"
import { formatMinorAmount } from "../lib/format-money.js"
import { CampaignReportView } from "./campaign-report-view.js"

export type CampaignReportProps = {
  orgId: string
  campaignId: string
}

// Composition only: strings + API behavior wired into the pure view.
export function CampaignReport({ orgId, campaignId }: CampaignReportProps) {
  const { t, i18n } = useTranslation("campaign")
  const { report, isLoading, error } = useCampaignReport(orgId, campaignId)

  return (
    <CampaignReportView
      report={report}
      isLoading={isLoading}
      errorMessage={error ? parseApiError(error).message : null}
      copy={{
        title: t("report.title"),
        attributedLeads: t("report.attributedLeads"),
        convertedLeads: t("report.convertedLeads"),
        opportunitiesWon: t("report.opportunitiesWon"),
        revenueByCurrency: t("report.revenueByCurrency"),
        cost: t("report.cost"),
        noRevenue: t("report.noRevenue"),
        unknownCost: t("report.unknownCost"),
      }}
      formatMoney={(amountMinor, currencyCode) =>
        formatMinorAmount(amountMinor, currencyCode, i18n.language)
      }
    />
  )
}
