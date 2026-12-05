import { useState } from "react"
import { useTranslation } from "react-i18next"

import { DataTableViewTabs } from "@workspace/ui/blocks/data-table"

import { AssemblyAbsorptionReport } from "./assembly-absorption"
import { AssemblyComponentUsageReport } from "./assembly-component-usage"
import { AssemblyOrdersSummaryReport } from "./assembly-orders-summary"
import { AssemblyReconciliationReport } from "./assembly-reconciliation"

type ReportTab = "summary" | "usage" | "reconciliation" | "absorption"

/** P8 reports page: R1 summary, R3 component usage and the I1 to I6 reconciliation check. */
export function AssemblyReports({ orgId }: { orgId: string }) {
  const { t } = useTranslation("assembly-order")
  const [tab, setTab] = useState<ReportTab>("summary")

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("reports.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("reports.description")}
        </p>
      </div>

      <DataTableViewTabs
        tabs={[
          { value: "summary", label: t("reports.tabs.summary") },
          { value: "usage", label: t("reports.tabs.usage") },
          { value: "reconciliation", label: t("reports.tabs.reconciliation") },
          { value: "absorption", label: t("reports.tabs.absorption") },
        ]}
        value={tab}
        onValueChange={(value) => setTab(value as ReportTab)}
        ariaLabel={t("reports.title")}
      />

      {tab === "summary" ? <AssemblyOrdersSummaryReport orgId={orgId} /> : null}
      {tab === "usage" ? <AssemblyComponentUsageReport orgId={orgId} /> : null}
      {tab === "reconciliation" ? (
        <AssemblyReconciliationReport orgId={orgId} />
      ) : null}
      {tab === "absorption" ? <AssemblyAbsorptionReport orgId={orgId} /> : null}
    </div>
  )
}
