import { useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyOrderCurrency,
  useAssemblyOrdersSummary,
  type AssemblyReportPeriod,
} from "../assembly-order-api"
import { formatMinor, statusLabel } from "../lib"
import {
  AssemblyOrdersSummaryView,
  type AssemblySummaryRow,
} from "./assembly-orders-summary-view"

/** R1: orders and total cost per status and warehouse for a period. */
export function AssemblyOrdersSummaryReport({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("assembly-order")
  const [period, setPeriod] = useState<AssemblyReportPeriod>({
    from: "",
    to: "",
  })
  const currency = useAssemblyOrderCurrency(orgId)
  const { summary, isLoading, error } = useAssemblyOrdersSummary(orgId, period)

  const rows: AssemblySummaryRow[] = (summary?.rows ?? []).map(
    (row, index) => ({
      key: `${row.status}-${row.warehouseId}-${index}`,
      statusLabel: statusLabel(t, row.status),
      warehouseLabel: row.warehouseName ?? t("reports.summary.noWarehouse"),
      orders: row.orders,
      totalCostLabel: formatMinor(
        row.totalCostMinor,
        row.currency ?? currency,
        i18n.language
      ),
    })
  )

  const totalLine = t("reports.summary.totalLine", {
    count: summary?.totalOrders ?? 0,
    cost: formatMinor(summary?.totalCostMinor ?? "0", currency, i18n.language),
  })

  return (
    <AssemblyOrdersSummaryView
      copy={{
        title: t("reports.summary.title"),
        description: t("reports.summary.description"),
        warehouse: t("reports.summary.warehouse"),
        status: t("reports.summary.status"),
        orders: t("reports.summary.orders"),
        totalCost: t("reports.summary.totalCost"),
        empty: t("reports.summary.empty"),
        fromDate: t("page.fromDate"),
        toDate: t("page.toDate"),
        totalLine,
      }}
      period={{ from: period.from ?? "", to: period.to ?? "" }}
      onFromChange={(from) => setPeriod((current) => ({ ...current, from }))}
      onToChange={(to) => setPeriod((current) => ({ ...current, to }))}
      rows={rows}
      isLoading={isLoading}
      error={error ? parseApiError(error).message || t("reports.error") : null}
    />
  )
}
