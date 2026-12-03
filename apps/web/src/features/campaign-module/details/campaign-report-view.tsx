import { Skeleton } from "@workspace/ui/components/skeleton"

import type { CampaignReport } from "../types.js"

export type CampaignReportViewCopy = {
  title: string
  attributedLeads: string
  convertedLeads: string
  opportunitiesWon: string
  revenueByCurrency: string
  cost: string
  noRevenue: string
  unknownCost: string
}

export interface CampaignReportViewProps {
  report: CampaignReport | null
  isLoading: boolean
  /** Already localized. Shown instead of the report when loading failed. */
  errorMessage?: string | null
  copy: CampaignReportViewCopy
  /** Already formatted for the current locale. */
  formatMoney: (amountMinor: string, currencyCode: string) => string
}

// UI only. No i18n, API, auth or navigation knowledge.
export function CampaignReportView({
  report,
  isLoading,
  errorMessage,
  copy,
  formatMoney,
}: CampaignReportViewProps) {
  if (isLoading) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <Skeleton className="h-5 w-1/4" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }

  if (!report) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {errorMessage}
      </p>
    )
  }

  return (
    <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
      <h2 className="mb-4 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
        {copy.title}
      </h2>
      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">
            {copy.attributedLeads}
          </dt>
          <dd className="text-lg font-semibold text-foreground tabular-nums">
            {report.leadsSourced}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {copy.convertedLeads}
          </dt>
          <dd className="text-lg font-semibold text-foreground tabular-nums">
            {report.convertedLeads}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {copy.opportunitiesWon}
          </dt>
          <dd className="text-lg font-semibold text-foreground tabular-nums">
            {report.opportunitiesWon}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{copy.cost}</dt>
          <dd className="text-lg font-semibold text-foreground tabular-nums">
            {report.costMinor !== null && report.currencyCode !== null
              ? formatMoney(report.costMinor, report.currencyCode)
              : copy.unknownCost}
          </dd>
        </div>
      </dl>
      <div className="mt-4 border-t border-border pt-4">
        <h3 className="mb-2 text-xs font-medium text-muted-foreground">
          {copy.revenueByCurrency}
        </h3>
        {report.revenueByCurrency.length === 0 ? (
          <p className="text-sm text-muted-foreground">{copy.noRevenue}</p>
        ) : (
          <ul className="space-y-1">
            {report.revenueByCurrency.map((row) => (
              <li
                key={row.currencyCode}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="text-muted-foreground">
                  <bdi dir="ltr">{row.currencyCode}</bdi>
                </span>
                <span className="font-medium text-foreground tabular-nums">
                  {formatMoney(row.amountMinor, row.currencyCode)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
