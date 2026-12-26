import { useTranslation } from "react-i18next"
import { Wallet } from "lucide-react"

import {
  CashDataSchema,
  formatDashboardMoney,
  sharePercent,
  type CashData,
  type DashboardSearch,
} from "../lib"
import { WidgetCard, ltr } from "./widget-card"

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]
const R = 42
const C = 2 * Math.PI * R

/** A donut of the positive balances. The centre shows the exact total. */
function Donut({ data }: { data: CashData }) {
  const { t, i18n } = useTranslation("dashboard")
  const positive = data.accounts.filter((a) => BigInt(a.balance) > 0n)
  const sum = positive.reduce((s, a) => s + BigInt(a.balance), 0n).toString()
  const lens = positive.map((a) => (sharePercent(a.balance, sum) / 100) * C)
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="relative size-36 shrink-0">
        <svg
          viewBox="0 0 100 100"
          className="size-full -rotate-90"
          role="img"
          aria-label={t("widgets.cash_breakdown")}
        >
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            strokeWidth="12"
            className="stroke-muted"
          />
          {positive.map((a, i) => {
            const len = lens[i]!
            const offset = lens.slice(0, i).reduce((x, y) => x + y, 0)
            return (
              <circle
                key={a.accountId}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                strokeWidth="12"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-offset}
                style={{ stroke: COLORS[i % COLORS.length] }}
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] text-muted-foreground">
            {t("ui.total")}
          </span>
          <span
            className="max-w-[6.5rem] text-xs font-semibold [overflow-wrap:anywhere] tabular-nums"
            dir="ltr"
          >
            {formatDashboardMoney(data.total, data.currency, i18n.language)}
          </span>
        </div>
      </div>
      <ul className="flex min-w-0 flex-[1_1_10rem] flex-col gap-2 text-sm">
        {data.accounts.map((a, i) => (
          <li
            key={a.accountId}
            className="flex items-center justify-between gap-2"
          >
            <span className="inline-flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: COLORS[i % COLORS.length] }}
                aria-hidden
              />
              {a.name}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {ltr(
                formatDashboardMoney(a.balance, data.currency, i18n.language)
              )}
            </span>
          </li>
        ))}
        <li className="text-xs text-muted-foreground">
          {t("ui.asOf", { date: ltr(data.asOf) })}
        </li>
      </ul>
    </div>
  )
}

export function CashCard({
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
      id="cash_breakdown"
      search={search}
      schema={CashDataSchema}
      icon={<Wallet className="size-4" />}
      className={className}
    >
      {(data) => <Donut data={data} />}
    </WidgetCard>
  )
}
