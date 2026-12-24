import { useTranslation } from "react-i18next"
import { ListChecks } from "lucide-react"

import {
  AttentionDataSchema,
  formatDashboardMoney,
  type DashboardSearch,
} from "../lib"
import { WidgetCard, ltr } from "./widget-card"

export function AttentionCard({
  orgId,
  search,
  className,
}: {
  orgId: string
  search: DashboardSearch
  className?: string
}) {
  const { t, i18n } = useTranslation("dashboard")
  return (
    <WidgetCard
      orgId={orgId}
      id="attention"
      search={search}
      schema={AttentionDataSchema}
      icon={<ListChecks className="size-4" />}
      className={className}
    >
      {(data) =>
        data.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("ui.none")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border text-sm">
            {data.rows.map((r) => (
              <li
                key={r.key}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span>
                  {t(`ui.attentionRows.${r.key}`, { defaultValue: r.key })}
                </span>
                <span className="flex items-center gap-2">
                  {r.amount !== undefined && r.currency && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {ltr(
                        formatDashboardMoney(
                          r.amount,
                          r.currency,
                          i18n.language
                        )
                      )}
                    </span>
                  )}
                  <span className="inline-flex min-w-7 justify-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
                    {r.count}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )
      }
    </WidgetCard>
  )
}
