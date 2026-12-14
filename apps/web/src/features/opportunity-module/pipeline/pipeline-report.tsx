import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { formatMinorAmount } from "../lib/money.js"
import { useOpportunityPipelineReportQuery } from "../opportunity-api.js"
import type { PipelineReportAgingBucket } from "../types.js"
import {
  PipelineReportView,
  type PipelineReportAgingRow,
} from "./pipeline-report-view.js"

export interface PipelineReportProps {
  orgId: string
}

// Composition only: strings + API behavior wired into the pure report view.
export function PipelineReport({ orgId }: PipelineReportProps) {
  const { t, i18n } = useTranslation("opportunity")
  const { report, isLoading, error } = useOpportunityPipelineReportQuery(orgId)

  const winRateLabel = useMemo(() => {
    if (!report || report.winRate.rate === null) return ""
    return new Intl.NumberFormat(i18n.language, {
      style: "percent",
      maximumFractionDigits: 1,
    }).format(report.winRate.rate)
  }, [report, i18n.language])

  const closedLabel = useMemo(
    () =>
      report
        ? t("report.closedDeals", {
            won: report.winRate.won,
            lost: report.winRate.lost,
          })
        : "",
    [report, t]
  )

  const averageSizes = useMemo(
    () =>
      (report?.averageDealSize ?? []).map((size) => ({
        currencyCode: size.currencyCode,
        label: formatMinorAmount(
          size.averageAmountMinor,
          size.currencyCode,
          i18n.language
        ),
      })),
    [report, i18n.language]
  )

  const toRows = useMemo(
    () =>
      (
        buckets: { bucket: PipelineReportAgingBucket; count: number }[]
      ): PipelineReportAgingRow[] =>
        buckets.map((row) => ({
          bucket: row.bucket,
          label: t(`report.buckets.${row.bucket}`),
          count: row.count,
        })),
    [t]
  )

  return (
    <PipelineReportView
      report={report}
      isLoading={isLoading}
      errorMessage={error ? parseApiError(error).message : null}
      winRateLabel={winRateLabel}
      closedLabel={closedLabel}
      averageSizes={averageSizes}
      agingByAge={toRows(report?.aging.byAge ?? [])}
      agingByStageAge={toRows(report?.aging.byStageAge ?? [])}
      copy={{
        title: t("report.title"),
        description: t("report.description"),
        winRate: t("report.winRate"),
        averageDealSize: t("report.averageDealSize"),
        aging: t("report.aging"),
        agingByAge: t("report.agingByAge"),
        agingByStageAge: t("report.agingByStageAge"),
        noClosedDeals: t("report.noClosedDeals"),
        noOpenDeals: t("report.noOpenDeals"),
      }}
    />
  )
}
