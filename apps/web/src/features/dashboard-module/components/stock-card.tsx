import { useTranslation } from "react-i18next"
import { Boxes } from "lucide-react"

import { formatQuantity } from "@/lib/format-quantity"

import { StockDataSchema, type DashboardSearch } from "../lib"
import { WidgetCard, ltr } from "./widget-card"

export function StockCard({
  orgId,
  search,
  className,
}: {
  orgId: string
  search: DashboardSearch
  className?: string
}) {
  const { t } = useTranslation("dashboard")
  return (
    <WidgetCard
      orgId={orgId}
      id="stock_snapshot"
      search={search}
      schema={StockDataSchema}
      icon={<Boxes className="size-4" />}
      className={className}
    >
      {(d) => (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="text-2xl font-semibold tabular-nums">
                {d.belowReorder}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("ui.belowReorder")}
              </p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="text-2xl font-semibold tabular-nums">
                {d.zeroOrNegative}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("ui.zeroOrNegative")}
              </p>
            </div>
          </div>
          {d.lowest.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                {t("ui.lowest")}
              </p>
              <ul className="flex flex-col divide-y divide-border text-sm">
                {d.lowest.map((i) => (
                  <li
                    key={i.itemId}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <span className="min-w-0 truncate">{i.name}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {ltr(formatQuantity(i.onHand))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </WidgetCard>
  )
}
