import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { useDashboardLayout } from "../dashboard-api"
import type { DashboardSearch } from "../lib"
import { DashboardWidgetCard, KPI_SPAN } from "./dashboard-widget-card"
import { PeriodTabs } from "./period-tabs"

type Props = {
  orgId: string
  search: DashboardSearch
  onSearchChange: (next: DashboardSearch) => void
  onOpenOrganization: () => void
}

/**
 * Header, period controls and every widget the layout response lists. The server decides which
 * widgets exist, so a widget the caller may not see is never requested.
 */
export function DashboardPage({
  orgId,
  search,
  onSearchChange,
  onOpenOrganization,
}: Props) {
  const { t } = useTranslation("dashboard")
  const layout = useDashboardLayout(orgId)
  const widgets = layout.data?.widgets ?? []

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("ui.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("ui.subtitle")}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={onOpenOrganization}
        >
          {t("ui.orgDetails")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <PeriodTabs value={search} onChange={onSearchChange} />
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={search.compare}
            onChange={(e) =>
              onSearchChange({ ...search, compare: e.target.checked })
            }
          />
          <span>{t("ui.compare")}</span>
        </label>
      </div>
      {layout.isLoading ? (
        <div className="grid grid-cols-12 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className={`h-32 rounded-2xl ${KPI_SPAN}`} />
          ))}
        </div>
      ) : layout.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t("ui.error")}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void layout.refetch()}
          >
            {t("ui.retry")}
          </Button>
        </div>
      ) : widgets.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ui.noWidgets")}</p>
      ) : (
        <div className="grid grid-cols-12 gap-4" data-testid="dashboard-grid">
          {widgets.map((w) => (
            <DashboardWidgetCard
              key={w.id}
              orgId={orgId}
              id={w.id}
              search={search}
            />
          ))}
        </div>
      )}
    </div>
  )
}
