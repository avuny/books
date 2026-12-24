import { useTranslation } from "react-i18next"
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react"

import {
  AGING_BUCKETS,
  AgingDataSchema,
  formatDashboardMoney,
  sharePercent,
  type AgingData,
  type DashboardSearch,
} from "../lib"
import { WidgetCard, ltr } from "./widget-card"

const SHADES = [
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-1)",
  "var(--destructive)",
]

function Aging({ data }: { data: AgingData }) {
  const { t, i18n } = useTranslation("dashboard")
  const money = (v: string) =>
    ltr(formatDashboardMoney(v, data.currency, i18n.language))
  return (
    <div className="flex flex-col gap-3">
      <p
        className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] tabular-nums sm:text-3xl"
        dir="ltr"
      >
        {formatDashboardMoney(data.total, data.currency, i18n.language)}
      </p>
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
        dir="ltr"
        aria-hidden
      >
        {AGING_BUCKETS.map((b, i) => (
          <span
            key={b}
            style={{
              width: `${sharePercent(data.buckets[b], data.total)}%`,
              background: SHADES[i],
            }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {AGING_BUCKETS.map((b, i) => (
          <li key={b} className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <span
                className="size-2.5 rounded-full"
                style={{ background: SHADES[i] }}
                aria-hidden
              />
              {t(`ui.buckets.${b}`)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {money(data.buckets[b])}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t("ui.overdue")} {money(data.overdue)} ·{" "}
        {t("ui.parties", { count: data.partyCount })}
      </p>
      {data.otherCurrencyRows > 0 && (
        <p className="text-xs text-muted-foreground">
          {t("ui.otherCurrencies", { count: data.otherCurrencyRows })}
        </p>
      )}
    </div>
  )
}

export function AgingCard({
  orgId,
  id,
  search,
  className,
}: {
  orgId: string
  id: "receivables" | "payables"
  search: DashboardSearch
  className?: string
}) {
  return (
    <WidgetCard
      orgId={orgId}
      id={id}
      search={search}
      schema={AgingDataSchema}
      className={className}
      icon={
        id === "receivables" ? (
          <ArrowDownToLine className="size-4" />
        ) : (
          <ArrowUpFromLine className="size-4" />
        )
      }
    >
      {(data) => <Aging data={data} />}
    </WidgetCard>
  )
}
