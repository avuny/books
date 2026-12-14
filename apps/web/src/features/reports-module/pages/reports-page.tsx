import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import { ExportButton } from "../components/export-button.js"
import { ReportChart } from "../components/report-chart.js"
import { ReportFilters } from "../components/report-filters.js"
import { ReportSelector } from "../components/report-selector.js"
import {
  ReportEmptyState,
  ReportErrorState,
  ReportLoadingState,
  ReportLockedState,
  ReportUnavailableState,
} from "../components/report-states.js"
import { ReportSummary } from "../components/report-summary.js"
import { SnapshotCapture } from "../components/snapshot-capture.js"
import { canExportReport } from "../lib/reports-permissions.js"
import { useReportsLabels } from "../lib/use-reports-labels.js"
import { ReportTable } from "../list/report-table.js"
import { SnapshotList } from "../list/snapshot-list.js"
import {
  useReportCatalogQuery,
  useReportQuery,
  useReportsAbilities,
} from "../reports-api.js"
import {
  EMPTY_REPORT_FILTERS,
  REPORT_DEFAULT_PAGE_SIZE,
  type ReportFiltersState,
  type ReportKey,
  type ReportViewMode,
} from "../types.js"

export type ReportsPageProps = {
  orgId: string
}

/**
 * HR reports hub (`/hr/reports`, D-REP-1): catalog-driven report
 * selector, period/department/branch filters, table/chart toggle,
 * CSV export and month-end snapshots. Availability and permitted
 * flags come from the catalog response; a locked report shows its
 * locked state, an unavailable report still fetches so the server
 * refusal is shown, and permission hiding is cosmetic only.
 * Copy is the contracts `reports` namespace (en/ar, RTL logical
 * utilities, semantic tokens for dark/light); the table/chart
 * toggle reuses the dashboard namespace's viewAs copy, which the
 * reports namespace does not carry.
 */
export function ReportsPage({ orgId }: ReportsPageProps) {
  const { t, getReportLabel, formatCount } = useReportsLabels()
  const { t: tDashboard } = useTranslation("dashboard")
  const abilities = useReportsAbilities(orgId)
  const catalogQuery = useReportCatalogQuery(orgId)
  const [selected, setSelected] = useState<ReportKey>("headcount")
  const [filters, setFilters] =
    useState<ReportFiltersState>(EMPTY_REPORT_FILTERS)
  const [viewMode, setViewMode] = useState<ReportViewMode>("table")
  const [page, setPage] = useState(1)

  const entry = useMemo(
    () =>
      catalogQuery.catalog?.reports.find(
        (candidate) => candidate.reportKey === selected,
      ) ?? null,
    [catalogQuery.catalog, selected],
  )
  const permitted = entry?.permitted ?? false
  const reportQuery = useReportQuery(orgId, selected, {
    page,
    pageSize: REPORT_DEFAULT_PAGE_SIZE,
    filters,
    enabled: permitted,
  })
  const report = reportQuery.report
  const pageCount = report
    ? Math.max(
        1,
        Math.ceil(report.pagination.total / report.pagination.pageSize),
      )
    : 1

  const selectReport = (reportKey: ReportKey) => {
    setSelected(reportKey)
    setPage(1)
  }
  const changeFilters = (next: ReportFiltersState) => {
    setFilters(next)
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {catalogQuery.isLoading ? (
        <ReportLoadingState />
      ) : catalogQuery.isError || !catalogQuery.catalog ? (
        <ReportErrorState
          error={catalogQuery.error}
          onRetry={() => void catalogQuery.refetch()}
        />
      ) : (
        <>
          <ReportSelector
            entries={catalogQuery.catalog.reports}
            selected={selected}
            onSelect={selectReport}
          />

          <section
            aria-label={getReportLabel(selected)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <ReportFilters
                orgId={orgId}
                reportKey={selected}
                filters={filters}
                onChange={changeFilters}
              />
              <div className="flex items-start gap-2">
                <div
                  role="group"
                  aria-label={getReportLabel(selected)}
                  className="flex gap-1"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === "table" ? "default" : "outline"}
                    aria-pressed={viewMode === "table"}
                    onClick={() => setViewMode("table")}
                  >
                    {tDashboard("ui.viewAsTable")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === "chart" ? "default" : "outline"}
                    aria-pressed={viewMode === "chart"}
                    onClick={() => setViewMode("chart")}
                  >
                    {tDashboard("ui.viewAsChart")}
                  </Button>
                </div>
                {canExportReport(abilities, selected) && permitted ? (
                  <ExportButton
                    orgId={orgId}
                    reportKey={selected}
                    filters={filters}
                  />
                ) : null}
              </div>
            </div>

            {entry && entry.source.availability !== "AVAILABLE" ? (
              <ReportUnavailableState
                availability={entry.source.availability}
              />
            ) : null}

            {!permitted ? (
              <ReportLockedState />
            ) : reportQuery.isLoading ? (
              <ReportLoadingState />
            ) : reportQuery.isError ? (
              <ReportErrorState
                error={reportQuery.error}
                onRetry={() => void reportQuery.refetch()}
              />
            ) : !report || report.rows.length === 0 ? (
              <>
                {report ? <ReportSummary report={report} /> : null}
                <ReportEmptyState />
              </>
            ) : (
              <>
                <ReportSummary report={report} />
                {viewMode === "table" ? (
                  <ReportTable report={report} />
                ) : (
                  <ReportChart report={report} />
                )}
                {pageCount > 1 ? (
                  <nav
                    aria-label={getReportLabel(selected)}
                    className="flex gap-1"
                  >
                    {Array.from(
                      { length: pageCount },
                      (_, index) => index + 1,
                    ).map((pageNumber) => (
                      <Button
                        key={pageNumber}
                        type="button"
                        size="sm"
                        variant={pageNumber === page ? "default" : "outline"}
                        aria-current={
                          pageNumber === page ? "page" : undefined
                        }
                        onClick={() => setPage(pageNumber)}
                      >
                        {formatCount(pageNumber)}
                      </Button>
                    ))}
                  </nav>
                ) : null}
              </>
            )}
          </section>

          <section
            aria-label={t("snapshots.title")}
            className="flex flex-col gap-3"
          >
            <h2 className="text-base font-semibold text-foreground">
              {t("snapshots.title")}
            </h2>
            {abilities.canCaptureSnapshot ? (
              <SnapshotCapture orgId={orgId} />
            ) : null}
            <SnapshotList orgId={orgId} />
          </section>
        </>
      )}
    </div>
  )
}
