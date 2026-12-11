import { Lock } from "lucide-react"

import { useReportsLabels } from "../lib/use-reports-labels.js"
import type { ReportCatalogEntry, ReportKey } from "../types.js"

export type ReportSelectorProps = {
  entries: ReportCatalogEntry[]
  selected: ReportKey
  onSelect: (reportKey: ReportKey) => void
}

/**
 * Report selector driven by the catalog response: availability and
 * permitted flags come from the server, so a locked or unavailable
 * report is labelled as such and stays selectable to show its
 * state (and the endpoint refusal), never silently dropped.
 * Keyboard operable: plain buttons in a labelled group.
 */
export function ReportSelector({
  entries,
  selected,
  onSelect,
}: ReportSelectorProps) {
  const { t, getReportLabel, getReportDescription, getAvailabilityLabel } =
    useReportsLabels()
  return (
    <div
      role="group"
      aria-label={t("title")}
      className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3"
    >
      {entries.map((entry) => {
        const isSelected = entry.reportKey === selected
        const locked = !entry.permitted
        const unavailable = entry.source.availability !== "AVAILABLE"
        return (
          <button
            key={entry.reportKey}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(entry.reportKey)}
            className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isSelected
                ? "border-primary bg-primary/5 text-foreground"
                : "border-border bg-card text-card-foreground hover:bg-muted/50"
            }`}
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              {getReportLabel(entry.reportKey)}
              {locked ? (
                <Lock className="size-3.5 text-muted-foreground" aria-hidden />
              ) : null}
            </span>
            <span className="text-xs text-muted-foreground">
              {getReportDescription(entry.reportKey)}
            </span>
            {locked || unavailable ? (
              <span className="text-xs font-medium text-muted-foreground">
                {locked
                  ? t("states.noPermissionTitle")
                  : getAvailabilityLabel(entry.source.availability)}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
