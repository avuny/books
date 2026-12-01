import { Skeleton } from "@workspace/ui/components/skeleton"

import type {
  PipelineReportAgingBucket,
  PipelineReportResponse,
} from "../types.js"

export type PipelineReportViewCopy = {
  title: string
  description: string
  winRate: string
  averageDealSize: string
  aging: string
  agingByAge: string
  agingByStageAge: string
  noClosedDeals: string
  noOpenDeals: string
}

/** One aging bucket, already translated and counted. */
export type PipelineReportAgingRow = {
  bucket: PipelineReportAgingBucket
  label: string
  count: number
}

export interface PipelineReportViewProps {
  report: PipelineReportResponse | null
  isLoading: boolean
  /** Already localized. Shown instead of the report when loading failed. */
  errorMessage?: string | null
  /** Already formatted percent ("66.7%"); "" when no deal closed. */
  winRateLabel: string
  /** Already translated closed-deal counts ("2 won · 1 lost"). */
  closedLabel: string
  /** Already formatted average size per currency; empty when none closed. */
  averageSizes: { currencyCode: string; label: string }[]
  agingByAge: PipelineReportAgingRow[]
  agingByStageAge: PipelineReportAgingRow[]
  copy: PipelineReportViewCopy
}

// UI only. No i18n, API, auth or navigation knowledge.
export function PipelineReportView({
  report,
  isLoading,
  errorMessage,
  winRateLabel,
  closedLabel,
  averageSizes,
  agingByAge,
  agingByStageAge,
  copy,
}: PipelineReportViewProps) {
  return (
    <section
      aria-label={copy.title}
      className="rounded-lg border border-border bg-card p-4"
    >
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">
          {copy.title}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>

      {isLoading ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-3" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : errorMessage ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {errorMessage}
        </p>
      ) : !report ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {copy.noClosedDeals}
        </p>
      ) : (
        <div className="mt-4 grid gap-6 sm:grid-cols-3">
          <div>
            <h3 className="text-xs font-medium text-muted-foreground">
              {copy.winRate}
            </h3>
            {winRateLabel ? (
              <>
                <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                  {winRateLabel}
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {closedLabel}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {copy.noClosedDeals}
              </p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-medium text-muted-foreground">
              {copy.averageDealSize}
            </h3>
            {averageSizes.length > 0 ? (
              <ul className="mt-1 space-y-1">
                {averageSizes.map((size) => (
                  <li
                    key={size.currencyCode}
                    className="text-sm text-foreground tabular-nums"
                  >
                    {size.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {copy.noClosedDeals}
              </p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-medium text-muted-foreground">
              {copy.aging}
            </h3>
            <AgingRows label={copy.agingByAge} rows={agingByAge} />
            <AgingRows label={copy.agingByStageAge} rows={agingByStageAge} />
            {report.aging.byAge.every((row) => row.count === 0) ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {copy.noOpenDeals}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}

function AgingRows({
  label,
  rows,
}: {
  label: string
  rows: PipelineReportAgingRow[]
}) {
  return (
    <div className="mt-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
        {rows.map((row) => (
          <li key={row.bucket} className="text-sm text-foreground tabular-nums">
            {row.label}: {row.count}
          </li>
        ))}
      </ul>
    </div>
  )
}
