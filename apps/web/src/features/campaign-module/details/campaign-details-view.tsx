import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { CampaignStatusBadge } from "../components/index.js"
import type { CampaignDto } from "../types.js"

export type CampaignDetailsViewCopy = {
  backLabel: string
  channelLabel: string
  statusLabel: string
  datesLabel: string
  costLabel: string
  currencyLabel: string
  ownerLabel: string
  createdLabel: string
  updatedLabel: string
}

export interface CampaignDetailsViewProps {
  campaign: CampaignDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the campaign when loading failed. */
  errorMessage?: string | null
  copy: CampaignDetailsViewCopy
  /** Already-translated status of THIS campaign. */
  statusLabel: string
  /** Already-translated channel of THIS campaign. */
  channelLabel: string
  /** Owner display name, or null when unknown. */
  ownerName: string | null
  unknownOwner: string
  /** Already formatted for the current locale. */
  cost: string
  /** Already formatted for the current locale. */
  dates: string
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  /** Usually the lifecycle + edit actions; omit when the user can't act. */
  actions?: ReactNode
  /** Usually the per-campaign report section. */
  report?: ReactNode
  /** Usually the recipient list section. */
  recipients?: ReactNode
}

// UI only. No i18n, API, auth or navigation knowledge.
export function CampaignDetailsView({
  campaign,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  channelLabel,
  ownerName,
  unknownOwner,
  cost,
  dates,
  createdAt,
  updatedAt,
  onBack,
  actions,
  report,
  recipients,
}: CampaignDetailsViewProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {onBack ? (
          <div>
            <Button type="button" variant="ghost" size="sm" disabled>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {copy.backLabel}
            </Button>
          </div>
        ) : null}
        <div className="grid gap-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    )
  }

  if (!campaign) {
    return (
      <div className="flex flex-col gap-6">
        {onBack ? (
          <div>
            <Button type="button" variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {copy.backLabel}
            </Button>
          </div>
        ) : null}
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {onBack ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {campaign.name}
            </h1>
            <CampaignStatusBadge status={campaign.status} label={statusLabel} />
          </div>
          <p className="text-sm text-muted-foreground">{channelLabel}</p>
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      {/* Fields */}
      <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.channelLabel}
            </dt>
            <dd className="font-medium text-foreground">{channelLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.statusLabel}
            </dt>
            <dd className="font-medium text-foreground">{statusLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{copy.datesLabel}</dt>
            <dd className="font-medium text-foreground tabular-nums">
              {dates}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{copy.costLabel}</dt>
            <dd className="font-medium text-foreground tabular-nums">{cost}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.currencyLabel}
            </dt>
            <dd className="font-medium text-foreground">
              {campaign.currencyCode ? (
                <bdi dir="ltr">{campaign.currencyCode}</bdi>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{copy.ownerLabel}</dt>
            <dd className="font-medium text-foreground">
              {ownerName ?? unknownOwner}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.createdLabel}
            </dt>
            <dd className="text-foreground">{createdAt}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {copy.updatedLabel}
            </dt>
            <dd className="text-foreground">{updatedAt}</dd>
          </div>
        </dl>
      </div>

      {report}
      {recipients}
    </div>
  )
}
