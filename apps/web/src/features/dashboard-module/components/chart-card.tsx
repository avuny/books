import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { BarChart3 } from "lucide-react"
import type { DashboardWidgetId } from "@avuny/contracts/dashboard"

import {
  ChartDataSchema,
  formatDashboardMoney,
  legendMoveForKey,
  legendTargetIndex,
  toggleHiddenSeries,
  type ChartData,
  type DashboardSearch,
} from "../lib"
import { WidgetCard, ltr } from "./widget-card"

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
]

/**
 * Monthly bars, one per series. Heights use Number for drawing only (a bar needs a ratio, not an
 * exact amount); every number a person reads comes from the exact string formatter.
 */
function Bars({ data }: { data: ChartData }) {
  const { t, i18n } = useTranslation("dashboard")
  const [active, setActive] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const [hidden, setHidden] = useState<string[]>([])
  const legendRefs = useRef<(HTMLButtonElement | null)[]>([])
  const allKeys = data.series.map((s) => s.key)
  const shown = data.series.filter((s) => !hidden.includes(s.key))
  const rtl = i18n.dir() === "rtl"
  const months = data.series[0]?.points.map((p) => p.month) ?? []
  const max = Math.max(
    1,
    ...data.series.flatMap((s) =>
      s.points.map((p) => Math.max(0, Number(p.value)))
    )
  )
  if (months.length === 0)
    return <p className="text-sm text-muted-foreground">{t("ui.none")}</p>
  const selected = active ?? months.length - 1
  return (
    <div className="flex flex-col gap-3">
      <div
        role="toolbar"
        aria-label={t("ui.legend")}
        data-testid="chart-legend"
        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground"
      >
        {data.series.map((s, i) => {
          const off = hidden.includes(s.key)
          return (
            <button
              key={s.key}
              type="button"
              ref={(el) => {
                legendRefs.current[i] = el
              }}
              aria-pressed={!off}
              data-testid={`legend-${s.key}`}
              onClick={() =>
                setHidden((h) => toggleHiddenSeries(h, s.key, allKeys))
              }
              onKeyDown={(e) => {
                const move = legendMoveForKey(e.key, rtl)
                if (!move) return
                e.preventDefault()
                legendRefs.current[
                  legendTargetIndex(move, i, data.series.length)
                ]?.focus()
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                className="size-2.5 rounded-full"
                style={{
                  background: off ? "transparent" : COLORS[i % COLORS.length],
                  border: `2px solid ${COLORS[i % COLORS.length]}`,
                }}
                aria-hidden
              />
              <span className={off ? "line-through opacity-60" : ""}>
                {t(`ui.series.${s.key}`)}
              </span>
            </button>
          )
        })}
      </div>
      <div
        className="rounded-xl bg-muted/40 px-3 py-2 text-sm"
        role="status"
        data-testid="chart-readout"
      >
        <span className="font-medium">{ltr(months[selected]!)}</span>
        {shown.map((s) => (
          <span key={s.key} className="ms-3 inline-block text-muted-foreground">
            {t(`ui.series.${s.key}`)}{" "}
            <span className="font-medium text-foreground tabular-nums">
              {ltr(
                formatDashboardMoney(
                  s.points[selected]?.value ?? "0",
                  data.currency,
                  i18n.language
                )
              )}
            </span>
          </span>
        ))}
      </div>
      <div>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          data-testid="chart-table-toggle"
          className="rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {asTable ? t("ui.viewAsChart") : t("ui.viewAsTable")}
        </button>
      </div>
      {asTable ? (
        <div
          className="max-h-56 overflow-auto rounded-xl border"
          data-testid="chart-table"
        >
          <table className="w-full text-start text-xs">
            <caption className="sr-only">{t("widgets.main_chart")}</caption>
            <thead className="bg-muted/40">
              <tr>
                <th scope="col" className="px-3 py-1.5 text-start font-medium">
                  {t("ui.month")}
                </th>
                {shown.map((s) => (
                  <th
                    key={s.key}
                    scope="col"
                    className="px-3 py-1.5 text-start font-medium"
                  >
                    {t(`ui.series.${s.key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => (
                <tr key={m} className="border-t">
                  <th
                    scope="row"
                    className="px-3 py-1.5 text-start font-normal whitespace-nowrap"
                  >
                    {ltr(m)}
                  </th>
                  {shown.map((s) => (
                    <td key={s.key} className="px-3 py-1.5 tabular-nums">
                      {ltr(
                        formatDashboardMoney(
                          s.points[i]?.value ?? "0",
                          data.currency,
                          i18n.language
                        )
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="flex h-44 items-end gap-1.5 sm:gap-2"
          role="group"
          aria-label={t("widgets.main_chart")}
        >
          {months.map((m, i) => (
            <button
              key={m}
              type="button"
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              aria-label={`${m}: ${shown.map((s) => `${t(`ui.series.${s.key}`)} ${formatDashboardMoney(s.points[i]?.value ?? "0", data.currency, i18n.language)}`).join(", ")}`}
              className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-ring ${i === selected ? "bg-muted/60" : ""}`}
            >
              <span className="flex h-full w-full items-end justify-center gap-0.5">
                {data.series.map((s, k) => {
                  if (hidden.includes(s.key)) return null
                  const v = Math.max(0, Number(s.points[i]?.value ?? 0))
                  return (
                    <span
                      key={s.key}
                      className="w-full max-w-5 rounded-t-md"
                      style={{
                        height: `${Math.max(v > 0 ? 3 : 0, (v / max) * 100)}%`,
                        background: COLORS[k % COLORS.length],
                      }}
                    />
                  )
                })}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {m.slice(5)}
              </span>
            </button>
          ))}
        </div>
      )}
      {data.truncated && (
        <p className="text-xs text-muted-foreground">{t("ui.truncated")}</p>
      )}
    </div>
  )
}

export function ChartCard({
  orgId,
  search,
  className,
}: {
  orgId: string
  search: DashboardSearch
  className?: string
}) {
  return (
    <WidgetCard
      orgId={orgId}
      id={"main_chart" as DashboardWidgetId}
      search={search}
      schema={ChartDataSchema}
      icon={<BarChart3 className="size-4" />}
      className={className}
    >
      {(data) => <Bars data={data} />}
    </WidgetCard>
  )
}
