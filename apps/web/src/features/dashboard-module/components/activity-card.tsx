import { useTranslation } from "react-i18next"
import { Activity } from "lucide-react"

import {
  ActivityDataSchema,
  formatDashboardMoney,
  type DashboardSearch,
} from "../lib"
import { formatDateOnly } from "@/lib/format-date"
import { WidgetCard, ltr } from "./widget-card"

const CHIP: Record<string, string> = {
  sales_invoice: "bg-primary/10 text-primary",
  customer_payment: "bg-success/15 text-success",
  sales_delivery: "bg-muted text-muted-foreground",
  vendor_bill:
    "bg-destructive/10 text-[oklch(0.5_0.2_25)] dark:text-destructive",
  vendor_payment: "bg-success/15 text-success",
  purchase_receipt: "bg-muted text-muted-foreground",
}

/** The Amount column shows only when at least one row carries an amount (see below). */
const showAmount = (
  rows: readonly { amount: string | null; currency: string | null }[]
): boolean => rows.some((r) => r.amount !== null && r.currency !== null)

export function ActivityCard({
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
      id="recent_activity"
      search={search}
      schema={ActivityDataSchema}
      icon={<Activity className="size-4" />}
      className={className}
    >
      {(d) =>
        d.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("ui.none")}</p>
        ) : (
          <div
            className="overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
            tabIndex={0}
            role="region"
            aria-label={t("widgets.recent_activity")}
          >
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                {/* #1224: the Amount column is money. A caller without the financial grant gets
                    null amounts from the server, so the column hides entirely instead of standing
                    empty next to the documents. */}
                <tr>
                  {[
                    t("ui.colNumber"),
                    t("ui.colType"),
                    t("ui.colDate"),
                    ...(showAmount(d.rows) ? [t("ui.colAmount")] : []),
                  ].map((h) => (
                    <th key={h} className="px-2 py-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr
                    key={`${r.type}-${r.id}`}
                    className="border-t border-border"
                  >
                    <td className="px-2 py-2 font-medium" dir="ltr">
                      {r.number}
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${CHIP[r.type] ?? "bg-muted"}`}
                      >
                        {t(`ui.activityTypes.${r.type}`, {
                          defaultValue: r.type,
                        })}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">
                      {formatDateOnly(r.date, i18n.language)}
                    </td>
                    {showAmount(d.rows) && (
                      <td className="px-2 py-2 tabular-nums">
                        {r.amount !== null && r.currency
                          ? ltr(
                              formatDashboardMoney(
                                r.amount,
                                r.currency,
                                i18n.language
                              )
                            )
                          : ""}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    </WidgetCard>
  )
}
