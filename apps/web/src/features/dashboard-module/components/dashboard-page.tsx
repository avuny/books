import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Banknote, CalendarDays, Coins, PiggyBank, Receipt, ShoppingCart, Timer, TrendingUp, Users, Warehouse } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import type { DashboardWidgetId } from "@avuny/contracts/dashboard"

import { useDashboardLayout } from "../dashboard-api"
import { isHrKpiWidget, isKpiWidget, type DashboardSearch } from "../lib"
import { ActivityCard } from "./activity-card"
import { AgingCard } from "./aging-card"
import { AttentionCard } from "./attention-card"
import { CashCard } from "./cash-card"
import { ChartCard } from "./chart-card"
import { HrKpiCard } from "./hr-kpi-card"
import { KpiCard } from "./kpi-card"
import { PeriodTabs } from "./period-tabs"
import { StockCard } from "./stock-card"

type Props = {
  orgId: string
  search: DashboardSearch
  onSearchChange: (next: DashboardSearch) => void
  onOpenOrganization: () => void
}

const KPI_ICONS: Record<string, ReactNode> = {
  income: <TrendingUp className="size-4" />,
  expenses: <Receipt className="size-4" />,
  net_profit: <PiggyBank className="size-4" />,
  cash_on_hand: <Banknote className="size-4" />,
  sales: <Coins className="size-4" />,
  purchases: <ShoppingCart className="size-4" />,
  stock_value: <Warehouse className="size-4" />,
  hr_headcount: <Users className="size-4" />,
  hr_absence: <Timer className="size-4" />,
  hr_leave_liability: <CalendarDays className="size-4" />,
}

const KPI_SPAN = "col-span-12 sm:col-span-6 xl:col-span-3"

/**
 * Header, period controls and every widget the layout response lists. The server decides which
 * widgets exist, so a widget the caller may not see is never requested.
 */
export function DashboardPage({ orgId, search, onSearchChange, onOpenOrganization }: Props) {
  const { t } = useTranslation("dashboard")
  const layout = useDashboardLayout(orgId)
  const widgets = layout.data?.widgets ?? []

  const render = (id: DashboardWidgetId) => {
    // HR KPIs are KPI-sized but not money KPIs (D-REP-13): they
    // render through HrKpiCard, never the money KpiCard.
    if (isHrKpiWidget(id)) {
      return <div key={id} className={KPI_SPAN}><HrKpiCard orgId={orgId} id={id} search={search} icon={KPI_ICONS[id]} /></div>
    }
    if (isKpiWidget(id)) {
      return <div key={id} className={KPI_SPAN}><KpiCard orgId={orgId} id={id} search={search} icon={KPI_ICONS[id]} /></div>
    }
    switch (id) {
      case "main_chart":
        return <ChartCard key={id} orgId={orgId} search={search} className="col-span-12 xl:col-span-8" />
      case "cash_breakdown":
        return <CashCard key={id} orgId={orgId} search={search} className="col-span-12 md:col-span-6 xl:col-span-4" />
      case "receivables":
      case "payables":
        return <AgingCard key={id} orgId={orgId} id={id} search={search} className="col-span-12 md:col-span-6 xl:col-span-4" />
      case "attention":
        return <AttentionCard key={id} orgId={orgId} search={search} className="col-span-12 md:col-span-6 xl:col-span-4" />
      case "stock_snapshot":
        return <StockCard key={id} orgId={orgId} search={search} className="col-span-12 md:col-span-6 xl:col-span-4" />
      case "recent_activity":
        return <ActivityCard key={id} orgId={orgId} search={search} className="col-span-12 xl:col-span-8" />
      default:
        return null
    }
  }

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("ui.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("ui.subtitle")}</p>
        </div>
        <Button variant="outline" size="sm" className="rounded-full" onClick={onOpenOrganization}>{t("ui.orgDetails")}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PeriodTabs value={search} onChange={onSearchChange} />
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={search.compare} onChange={(e) => onSearchChange({ ...search, compare: e.target.checked })} />
          <span>{t("ui.compare")}</span>
        </label>
      </div>
      {layout.isLoading ? (
        <div className="grid grid-cols-12 gap-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className={`h-32 rounded-2xl ${KPI_SPAN}`} />)}
        </div>
      ) : layout.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t("ui.error")}</p>
          <Button size="sm" variant="outline" onClick={() => void layout.refetch()}>{t("ui.retry")}</Button>
        </div>
      ) : widgets.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ui.noWidgets")}</p>
      ) : (
        <div className="grid grid-cols-12 gap-4" data-testid="dashboard-grid">
          {widgets.map((w) => render(w.id))}
        </div>
      )}
    </div>
  )
}
