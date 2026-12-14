import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyComponentUsage,
  type AssemblyReportPeriod,
} from "../assembly-order-api"
import { formatQty } from "../lib"
import {
  AssemblyComponentUsageView,
  type AssemblyUsageRow,
} from "./assembly-component-usage-view"

const PAGE_SIZE = 50

/** R3: component usage by item, actual against the BOM plan (yield variance). */
export function AssemblyComponentUsageReport({ orgId }: { orgId: string }) {
  const { t } = useTranslation("assembly-order")
  const [period, setPeriod] = useState<AssemblyReportPeriod>({
    from: "",
    to: "",
  })
  const [offset, setOffset] = useState(0)
  const { usage, isLoading, error } = useAssemblyComponentUsage(orgId, {
    ...period,
    limit: PAGE_SIZE,
    offset,
  })

  const rows: AssemblyUsageRow[] = (usage?.rows ?? []).map((row, index) => ({
    key: `${row.itemId}-${offset + index}`,
    itemLabel: row.itemName ?? row.itemId,
    actualLabel: formatQty(row.actualBaseQty),
    plannedLabel:
      row.plannedBaseQty === null
        ? t("reports.usage.noPlan")
        : formatQty(row.plannedBaseQty),
    varianceLabel: formatQty(row.varianceBaseQty),
    orders: row.orders,
    withoutPlan: row.ordersWithoutPlan,
  }))

  const total = usage?.total ?? 0
  const shown = rows.length === 0 ? 0 : Math.min(offset + rows.length, total)
  const pageLine = t("reports.usage.page", { shown, total })

  return (
    <AssemblyComponentUsageView
      copy={{
        title: t("reports.usage.title"),
        description: t("reports.usage.description"),
        item: t("reports.usage.item"),
        actual: t("reports.usage.actual"),
        planned: t("reports.usage.planned"),
        variance: t("reports.usage.variance"),
        orders: t("reports.usage.orders"),
        withoutPlan: t("reports.usage.withoutPlan"),
        empty: t("reports.usage.empty"),
        fromDate: t("page.fromDate"),
        toDate: t("page.toDate"),
        pageLine,
        previous: t("reports.usage.previous"),
        next: t("reports.usage.next"),
      }}
      period={{ from: period.from ?? "", to: period.to ?? "" }}
      onFromChange={(from) => {
        setOffset(0)
        setPeriod((current) => ({ ...current, from }))
      }}
      onToChange={(to) => {
        setOffset(0)
        setPeriod((current) => ({ ...current, to }))
      }}
      rows={rows}
      isLoading={isLoading}
      error={error ? parseApiError(error).message || t("reports.error") : null}
      canGoPrevious={offset > 0}
      canGoNext={offset + PAGE_SIZE < total}
      onPrevious={() =>
        setOffset((current) => Math.max(0, current - PAGE_SIZE))
      }
      onNext={() => setOffset((current) => current + PAGE_SIZE)}
    />
  )
}
