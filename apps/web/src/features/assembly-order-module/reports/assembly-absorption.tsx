import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyAbsorption,
  useAssemblyOrderCurrency,
  type AssemblyReportPeriod,
} from "../assembly-order-api"
import { absorptionVarianceKey, formatMinor } from "../lib"
import {
  AssemblyAbsorptionView,
  type AssemblyAbsorptionAccountRow,
  type AssemblyAbsorptionCostTypeRow,
  type AssemblyAbsorptionIncompleteRow,
} from "./assembly-absorption-view"

/** R5: absorbed cost from posted assembly journals against the actual cost on the named expense accounts. */
export function AssemblyAbsorptionReport({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("assembly-order")
  const [period, setPeriod] = useState<AssemblyReportPeriod>({
    from: "",
    to: "",
  })
  const currency = useAssemblyOrderCurrency(orgId)
  const { report, isLoading, error } = useAssemblyAbsorption(orgId, period)

  const money = (minor: string | null) =>
    formatMinor(minor, currency, i18n.language)
  const accountLabel = (code: string | null, name: string | null) =>
    code ? `${code} ${name ?? ""}`.trim() : t("reports.absorption.noAccount")
  const costTypeLabel = (name: string | null, id: string) => name ?? id

  const accounts: AssemblyAbsorptionAccountRow[] = (report?.accounts ?? []).map(
    (row) => ({
      key: row.accountId,
      accountLabel: accountLabel(row.accountCode, row.accountName),
      actualLabel: money(row.actualMinor),
      costTypeCount: row.costTypes.length,
    })
  )

  const costTypes: AssemblyAbsorptionCostTypeRow[] = (
    report?.accounts ?? []
  ).flatMap((row) =>
    row.costTypes.map((costType) => ({
      key: `${row.accountId}-${costType.costTypeId}`,
      costTypeLabel: costTypeLabel(costType.costTypeName, costType.costTypeId),
      accountLabel: accountLabel(row.accountCode, row.accountName),
      absorbedLabel: money(costType.absorbedMinor),
    }))
  )

  const incomplete: AssemblyAbsorptionIncompleteRow[] = (
    report?.incomplete ?? []
  ).map((row) => ({
    key: row.costTypeId,
    costTypeLabel: costTypeLabel(row.costTypeName, row.costTypeId),
    absorbedLabel: money(row.absorbedMinor),
  }))

  const notices: string[] = []
  if (report) {
    if (!report.absorbedAccount) notices.push(t("reports.absorption.unmapped"))
    if (!report.actualComplete) {
      notices.push(t("reports.absorption.actualIncomplete"))
    }
    if (report.accountCheck === "MISMATCH") {
      notices.push(
        t("reports.absorption.accountCheckMismatch", {
          movement: money(report.accountMovementMinor),
          absorbed: money(report.absorbedMinor),
        })
      )
    } else if (report.accountCheck === "MATCH") {
      notices.push(t("reports.absorption.accountCheckMatch"))
    }
  }

  // "Fully absorbed" is a claim that both totals agree, so the card only says it when the report can
  // actually compare them (see absorptionVarianceKey).
  const varianceKey = report ? absorptionVarianceKey(report) : null

  return (
    <AssemblyAbsorptionView
      copy={{
        title: t("reports.absorption.title"),
        description: t("reports.absorption.description"),
        absorbed: t("reports.absorption.absorbed"),
        actual: t("reports.absorption.actual"),
        difference: t("reports.absorption.difference"),
        varianceLabel: varianceKey
          ? t(`reports.absorption.${varianceKey}`)
          : "",
        account: t("reports.absorption.account"),
        costType: t("reports.absorption.costType"),
        absorbedTitle: t("reports.absorption.absorbedTitle"),
        actualTitle: t("reports.absorption.actualTitle"),
        incompleteTitle: t("reports.absorption.incompleteTitle"),
        incompleteBody: t("reports.absorption.incompleteBody", {
          count: incomplete.length,
        }),
        fromDate: t("page.fromDate"),
        toDate: t("page.toDate"),
        empty: t("reports.absorption.empty"),
      }}
      period={{ from: period.from ?? "", to: period.to ?? "" }}
      onFromChange={(from) => setPeriod((current) => ({ ...current, from }))}
      onToChange={(to) => setPeriod((current) => ({ ...current, to }))}
      absorbedLabel={money(report?.absorbedMinor ?? null)}
      actualLabel={money(report?.actualMinor ?? null)}
      differenceLabel={money(report?.differenceMinor ?? null)}
      notices={notices}
      accounts={accounts}
      costTypes={costTypes}
      incomplete={incomplete}
      isLoading={isLoading}
      error={error ? parseApiError(error).message || t("reports.error") : null}
    />
  )
}
