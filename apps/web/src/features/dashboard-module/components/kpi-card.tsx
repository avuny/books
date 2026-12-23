import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import type { DashboardWidgetId } from "@avuny/contracts/dashboard"

import { useDashboardWidget } from "../dashboard-api"
import {
  formatDashboardMoney,
  parseKpi,
  widgetRangeInput,
  type DashboardSearch,
} from "../lib"
import { DeltaChip } from "./delta-chip"
import { WidgetShell, ltr } from "./widget-card"

type Props = {
  orgId: string
  id: DashboardWidgetId
  search: DashboardSearch
  icon?: ReactNode
}

/** One KPI. Loading, error and a real zero are three different things on screen. */
export function KpiCard({ orgId, id, search, icon }: Props) {
  const { t, i18n } = useTranslation("dashboard")
  const q = useDashboardWidget(orgId, id, widgetRangeInput(search))
  const kpi = q.data ? parseKpi(q.data.data) : null
  const state = q.isLoading ? "loading" : kpi ? "ready" : "error"

  return (
    <WidgetShell
      testId={`kpi-${id}`}
      title={t(`widgets.${id}`)}
      icon={icon}
      state={state}
      action={
        kpi &&
        search.compare &&
        (kpi.changeBp !== null ||
          (kpi.previous === "0" && kpi.value !== "0")) ? (
          <DeltaChip id={id} changeBp={kpi.changeBp} />
        ) : undefined
      }
    >
      {q.isLoading ? (
        <div className="flex flex-col gap-2" aria-label={t("ui.loading")}>
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-4 w-28" />
        </div>
      ) : !kpi ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t("ui.error")}</p>
          <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
            {t("ui.retry")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <p
            className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere] tabular-nums xl:text-2xl 2xl:text-3xl"
            dir="ltr"
            style={{ unicodeBidi: "isolate" }}
          >
            {formatDashboardMoney(kpi.value, kpi.currency, i18n.language)}
          </p>
          <p className="text-xs text-muted-foreground">
            {search.compare && kpi.previous !== null
              ? `${t("ui.previous")} ${ltr(formatDashboardMoney(kpi.previous, kpi.currency, i18n.language))}`
              : search.compare
                ? t("ui.noChange")
                : ""}
          </p>
          {kpi.asOf ? (
            <p className="text-xs text-muted-foreground">
              {t("ui.asOf", { date: ltr(kpi.asOf) })}
            </p>
          ) : kpi.from && kpi.to ? (
            <p className="text-xs text-muted-foreground">
              {t("ui.period", { from: ltr(kpi.from), to: ltr(kpi.to) })}
            </p>
          ) : null}
          {kpi.basis === "gross" && (
            <p className="text-xs text-muted-foreground">{t("ui.gross")}</p>
          )}
          {!!kpi.otherCurrencyCount && (
            <p className="text-xs text-muted-foreground">
              {t("ui.otherCurrencies", { count: kpi.otherCurrencyCount })}
            </p>
          )}
        </div>
      )}
    </WidgetShell>
  )
}
