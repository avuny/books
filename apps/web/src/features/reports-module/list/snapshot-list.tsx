import { useState } from "react"

import { Button } from "@workspace/ui/components/button"

import {
  ReportErrorState,
  ReportLoadingState,
} from "../components/report-states.js"
import { useReportsLabels } from "../lib/use-reports-labels.js"
import { useReportSnapshotsQuery } from "../reports-api.js"
import { REPORT_DEFAULT_PAGE_SIZE } from "../types.js"

/**
 * Snapshot history: month, version, entry count and capture time
 * per immutable version (D-REP-2). Entries themselves carry no
 * sensitive fields and are not listed here.
 */
export function SnapshotList({ orgId }: { orgId: string }) {
  const { t, getSnapshotStatusLabel, formatDate, formatDateTime, formatCount } =
    useReportsLabels()
  const [page, setPage] = useState(1)
  const { snapshots, total, isLoading, isError, error, refetch } =
    useReportSnapshotsQuery(orgId, {
      page,
      pageSize: REPORT_DEFAULT_PAGE_SIZE,
      enabled: true,
    })
  const pageCount = Math.max(1, Math.ceil(total / REPORT_DEFAULT_PAGE_SIZE))

  if (isLoading) return <ReportLoadingState />
  if (isError) {
    return <ReportErrorState error={error} onRetry={() => void refetch()} />
  }
  if (snapshots.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
        <p className="text-sm font-medium text-foreground">
          {t("snapshots.emptyTitle")}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("snapshots.emptyDescription")}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-muted/50">
              {[
                t("columns.month"),
                t("columns.version"),
                t("columns.status"),
                t("columns.entries"),
                t("columns.capturedAt"),
              ].map((header) => (
                <th
                  key={header}
                  scope="col"
                  className="px-3 py-2 text-start font-medium text-muted-foreground"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {snapshots.map((snapshot) => (
              <tr
                key={snapshot.id}
                className="border-t border-border bg-card text-card-foreground"
              >
                <td className="px-3 py-2 text-start tabular-nums">
                  {formatDate(snapshot.month)}
                </td>
                <td className="px-3 py-2 text-start tabular-nums">
                  {formatCount(snapshot.version)}
                </td>
                <td className="px-3 py-2 text-start">
                  {getSnapshotStatusLabel(snapshot.status)}
                </td>
                <td className="px-3 py-2 text-start tabular-nums">
                  {formatCount(snapshot.entryCount)}
                </td>
                <td className="px-3 py-2 text-start tabular-nums">
                  {formatDateTime(snapshot.capturedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 ? (
        <nav aria-label={t("snapshots.title")} className="flex gap-1">
          {Array.from({ length: pageCount }, (_, index) => index + 1).map(
            (pageNumber) => (
              <Button
                key={pageNumber}
                type="button"
                size="sm"
                variant={pageNumber === page ? "default" : "outline"}
                aria-current={pageNumber === page ? "page" : undefined}
                onClick={() => setPage(pageNumber)}
              >
                {formatCount(pageNumber)}
              </Button>
            ),
          )}
        </nav>
      ) : null}
    </div>
  )
}
