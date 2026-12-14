import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { LeadStatusBadge } from "../components/index.js"
import type { LeadDto } from "../types.js"

export type LeadDetailsViewCopy = {
  backLabel: string
  contactTitle: string
  contactNameLabel: string
  companyLabel: string
  emailLabel: string
  phoneLabel: string
  sourceLabel: string
  statusLabel: string
  ownerLabel: string
  timelineTitle: string
  timelineCreated: string
  timelineCurrentStatus: string
  disqualifiedReasonLabel: string
  convertedCustomerLabel: string
  viewCustomerLabel: string
  campaignLabel: string
  opportunitiesTitle: string
  noOpportunities: string
  createdLabel: string
  updatedLabel: string
}

export interface LeadDetailsViewProps {
  lead: LeadDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the lead when loading failed. */
  errorMessage?: string | null
  copy: LeadDetailsViewCopy
  /** Already-translated status of THIS lead. */
  statusLabel: string
  /** Already-translated source of THIS lead ("" when none). */
  sourceLabel: string
  /** Owner display name, or null when unknown. */
  ownerName: string | null
  unknownOwner: string
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  onBack?: () => void
  onViewCustomer?: () => void
  /** Attributed campaign name; shown only when the Lead has a campaign_id. */
  campaignName?: string | null
  onViewCampaign?: () => void
  /** Usually the lifecycle + edit actions; omit when the user can't act. */
  actions?: ReactNode
}

// UI only. No i18n, API, auth or navigation knowledge.
export function LeadDetailsView({
  lead,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  sourceLabel,
  ownerName,
  unknownOwner,
  createdAt,
  updatedAt,
  onBack,
  onViewCustomer,
  campaignName,
  onViewCampaign,
  actions,
}: LeadDetailsViewProps) {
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

  if (!lead) {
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

  const displayName = lead.companyName ?? lead.contactName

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
              {displayName}
            </h1>
            <LeadStatusBadge status={lead.status} label={statusLabel} />
          </div>
          {lead.companyName ? (
            <p className="text-sm text-muted-foreground">{lead.contactName}</p>
          ) : null}
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Contact snapshot */}
        <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
          <h2 className="mb-4 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
            {copy.contactTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.contactNameLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {lead.contactName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.companyLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {lead.companyName ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.emailLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {lead.email ? (
                  <bdi dir="ltr" className="text-start">
                    {lead.email}
                  </bdi>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.phoneLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {lead.phone ? (
                  <bdi dir="ltr" className="text-start">
                    {lead.phone}
                  </bdi>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.sourceLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {sourceLabel || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.ownerLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {ownerName ?? unknownOwner}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.statusLabel}
              </dt>
              <dd className="font-medium text-foreground">{statusLabel}</dd>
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
            {lead.disqualifiedReason ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  {copy.disqualifiedReasonLabel}
                </dt>
                <dd className="font-medium text-foreground">
                  {lead.disqualifiedReason}
                </dd>
              </div>
            ) : null}
            {lead.convertedPartyId ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  {copy.convertedCustomerLabel}
                </dt>
                <dd className="font-medium text-foreground">
                  {onViewCustomer ? (
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0"
                      onClick={onViewCustomer}
                    >
                      {copy.viewCustomerLabel}
                    </Button>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            ) : null}
            {campaignName ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  {copy.campaignLabel}
                </dt>
                <dd className="font-medium text-foreground">
                  {onViewCampaign ? (
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0"
                      onClick={onViewCampaign}
                    >
                      {campaignName}
                    </Button>
                  ) : (
                    campaignName
                  )}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        {/* Status history (from the lead record; no audit read endpoint exists yet) */}
        <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
          <h2 className="mb-4 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
            {copy.timelineTitle}
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.timelineCreated}
              </dt>
              <dd className="text-foreground">{createdAt}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.timelineCurrentStatus}
              </dt>
              <dd className="font-medium text-foreground">
                {statusLabel}
                <span className="block text-xs font-normal text-muted-foreground">
                  {updatedAt}
                </span>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Linked opportunities (summary only; the deal split owns the detail) */}
      <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
        <h2 className="mb-4 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
          {copy.opportunitiesTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.noOpportunities}</p>
      </div>
    </div>
  )
}
