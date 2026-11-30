import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Skeleton } from "@workspace/ui/components/skeleton"
import type { DashboardWidgetId } from "@avuny/contracts/dashboard"

import { useDashboardWidget } from "../dashboard-api"
import {
  changeTone,
  formatDashboardChange,
  formatDashboardMoney,
  parseKpi,
  type DashboardSearch,
} from "../lib"

type Props = { orgId: string; id: DashboardWidgetId; search: DashboardSearch }

/** Dates and numbers keep their left-to-right order inside Arabic sentences. */
const ltr = (v: string) => `\u2066${v}\u2069`

const TONE = {
  good: "text-emerald-700 dark:text-emerald-400",
  bad: "text-red-700 dark:text-red-400",
  neutral: "text-muted-foreground",
} as const

/** One KPI. Loading, error and a real zero are three different things on screen. */
export function KpiCard({ orgId, id, search }: Props) {
  const { t, i18n } = useTranslation("dashboard")
  const q = useDashboardWidget(orgId, id, {
    range: search.range,
    compare: search.compare ? "true" : "false",
  })
  const title = t(`widgets.${id}`)
  const kpi = q.data ? parseKpi(q.data.data) : null

  return (
    <Card data-testid={`kpi-${id}`} data-state={q.isLoading ? "loading" : kpi ? "ready" : "error"}>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {q.isLoading ? (
          <>
            <Skeleton className="h-8 w-32" aria-label={t("ui.loading")} />
            <Skeleton className="h-4 w-24" />
          </>
        ) : !kpi ? (
          <div role="alert" className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">{t("ui.error")}</p>
            <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
              {t("ui.retry")}
            </Button>
          </div>
        ) : (
          <>
            <p className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl" dir="ltr" style={{ unicodeBidi: "isolate" }}>
              {formatDashboardMoney(kpi.value, kpi.currency, i18n.language)}
            </p>
            {search.compare && (
              <p className={`text-xs ${TONE[changeTone(id, kpi.changeBp)]}`}>
                {kpi.changeBp === null ? (
                  t("ui.noChange")
                ) : (
                  <>
                    <span dir="ltr" style={{ unicodeBidi: "isolate" }}>
                      {formatDashboardChange(kpi.changeBp)}
                    </span>
                    {` · ${t("ui.previous")}`}
                    {kpi.previous !== null && (
                      <>
                        {" "}
                        <span dir="ltr" style={{ unicodeBidi: "isolate" }}>
                          {formatDashboardMoney(kpi.previous, kpi.currency, i18n.language)}
                        </span>
                      </>
                    )}
                  </>
                )}
              </p>
            )}
            {kpi.asOf ? (
              <p className="text-xs text-muted-foreground">{t("ui.asOf", { date: ltr(kpi.asOf) })}</p>
            ) : kpi.from && kpi.to ? (
              <p className="text-xs text-muted-foreground">{t("ui.period", { from: ltr(kpi.from), to: ltr(kpi.to) })}</p>
            ) : null}
            {kpi.basis === "gross" && <p className="text-xs text-muted-foreground">{t("ui.gross")}</p>}
            {!!kpi.otherCurrencyCount && (
              <p className="text-xs text-muted-foreground">{t("ui.otherCurrencies", { count: kpi.otherCurrencyCount })}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
