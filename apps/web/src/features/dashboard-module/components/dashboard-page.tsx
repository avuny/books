import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { useDashboardLayout } from "../dashboard-api"
import { HEADER_RANGE_PRESETS, isKpiWidget, type DashboardSearch } from "../lib"
import { KpiCard } from "./kpi-card"

type Props = {
  orgId: string
  search: DashboardSearch
  onSearchChange: (next: DashboardSearch) => void
  onOpenOrganization: () => void
}

/**
 * Header, period controls and the KPI row. The layout response decides which widgets exist, so a
 * widget the caller may not see is never requested. Other widgets arrive in later slices.
 */
export function DashboardPage({ orgId, search, onSearchChange, onOpenOrganization }: Props) {
  const { t } = useTranslation("dashboard")
  const layout = useDashboardLayout(orgId)
  const kpis = (layout.data?.widgets ?? []).filter((w) => isKpiWidget(w.id))

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("ui.subtitle")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onOpenOrganization}>
          {t("ui.orgDetails")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span>{t("ui.range.label")}</span>
          <NativeSelect
            value={search.range}
            onChange={(e) =>
              onSearchChange({ ...search, range: e.target.value as DashboardSearch["range"] })
            }
          >
            {HEADER_RANGE_PRESETS.map((r) => (
              <NativeSelectOption key={r} value={r}>
                {t(`ui.range.${r}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={search.compare}
            onChange={(e) => onSearchChange({ ...search, compare: e.target.checked })}
          />
          <span>{t("ui.compare")}</span>
        </label>
      </div>
      {layout.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : layout.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">{t("ui.error")}</p>
          <Button size="sm" variant="outline" onClick={() => void layout.refetch()}>
            {t("ui.retry")}
          </Button>
        </div>
      ) : kpis.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ui.noWidgets")}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="dashboard-kpis">
          {kpis.map((w) => (
            <KpiCard key={w.id} orgId={orgId} id={w.id} search={search} />
          ))}
        </div>
      )}
    </div>
  )
}
