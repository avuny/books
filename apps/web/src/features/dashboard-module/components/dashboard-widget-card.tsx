import type { ReactNode } from "react"
import {
  Banknote,
  CalendarDays,
  Coins,
  PiggyBank,
  Receipt,
  ShoppingCart,
  Timer,
  TrendingUp,
  Users,
  Warehouse,
} from "lucide-react"
import type { DashboardWidgetId } from "@avuny/contracts/dashboard"

import { isHrKpiWidget, isKpiWidget, type DashboardSearch } from "../lib"
import { ActivityCard } from "./activity-card"
import { AgingCard } from "./aging-card"
import { AttentionCard } from "./attention-card"
import { CashCard } from "./cash-card"
import { ChartCard } from "./chart-card"
import { HrKpiCard } from "./hr-kpi-card"
import { KpiCard } from "./kpi-card"
import { StockCard } from "./stock-card"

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

export const KPI_SPAN = "col-span-12 sm:col-span-6 xl:col-span-3"

type Props = {
  orgId: string
  id: DashboardWidgetId
  search: DashboardSearch
  /** Grid span override; defaults to the dashboard page's own span for the widget. */
  className?: string
}

/**
 * One dashboard widget card by id, shared by the dashboard page and the per-mode
 * workspace (#622 slice 3) so both surfaces render the same card for the same
 * widget. Each card fetches through the widget endpoint, which re-authorizes its
 * own read — being listed in a layout never authorizes data.
 */
export function DashboardWidgetCard({ orgId, id, search, className }: Props) {
  // HR KPIs are KPI-sized but not money KPIs (D-REP-13): they
  // render through HrKpiCard, never the money KpiCard.
  if (isHrKpiWidget(id)) {
    return (
      <div className={className ?? KPI_SPAN}>
        <HrKpiCard orgId={orgId} id={id} search={search} icon={KPI_ICONS[id]} />
      </div>
    )
  }
  if (isKpiWidget(id)) {
    return (
      <div className={className ?? KPI_SPAN}>
        <KpiCard orgId={orgId} id={id} search={search} icon={KPI_ICONS[id]} />
      </div>
    )
  }
  switch (id) {
    case "main_chart":
      return (
        <ChartCard
          orgId={orgId}
          search={search}
          className={className ?? "col-span-12 xl:col-span-8"}
        />
      )
    case "cash_breakdown":
      return (
        <CashCard
          orgId={orgId}
          search={search}
          className={className ?? "col-span-12 md:col-span-6 xl:col-span-4"}
        />
      )
    case "receivables":
    case "payables":
      return (
        <AgingCard
          orgId={orgId}
          id={id}
          search={search}
          className={className ?? "col-span-12 md:col-span-6 xl:col-span-4"}
        />
      )
    case "attention":
      return (
        <AttentionCard
          orgId={orgId}
          search={search}
          className={className ?? "col-span-12 md:col-span-6 xl:col-span-4"}
        />
      )
    case "stock_snapshot":
      return (
        <StockCard
          orgId={orgId}
          search={search}
          className={className ?? "col-span-12 md:col-span-6 xl:col-span-4"}
        />
      )
    case "recent_activity":
      return (
        <ActivityCard
          orgId={orgId}
          search={search}
          className={className ?? "col-span-12 xl:col-span-8"}
        />
      )
    default:
      return null
  }
}
