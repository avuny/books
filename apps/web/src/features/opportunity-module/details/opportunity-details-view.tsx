import type { ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { OpportunityStageBadge } from "../components/index.js"
import type { OpportunityDto } from "../types.js"

export type OpportunityDetailsViewCopy = {
  backLabel: string
  titleLabel: string
  amountLabel: string
  expectedCloseDateLabel: string
  leadLabel: string
  ownerLabel: string
  partyLabel: string
  stageLabel: string
  createdLabel: string
  updatedLabel: string
  lostReasonLabel: string
  wonAtLabel: string
  lostAtLabel: string
  timelineTitle: string
  timelineCreated: string
  timelineCurrentStage: string
  viewPartyLabel: string
}

export interface OpportunityDetailsViewProps {
  opportunity: OpportunityDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the opportunity when loading failed. */
  errorMessage?: string | null
  copy: OpportunityDetailsViewCopy
  /** Already-translated stage of THIS opportunity. */
  statusLabel: string
  /** Already formatted for the current locale. */
  amountLabel: string
  /** Already formatted for the current locale, or "—" when none. */
  expectedCloseDateLabel: string
  /** Lead display name, or null when unknown. */
  leadName: string | null
  /** Owner display name, or null when unknown. */
  ownerName: string | null
  /** Linked customer display name, or null when there is none / unknown. */
  partyName: string | null
  unknownLead: string
  unknownOwner: string
  unknownParty: string
  /** Already formatted for the current locale. */
  createdAt: string
  updatedAt: string
  /** Already formatted for the current locale, or null when not won. */
  wonAt: string | null
  /** Already formatted for the current locale, or null when not lost. */
  lostAt: string | null
  onBack?: () => void
  onViewParty?: () => void
  /** Usually the lifecycle + edit actions; omit when the user can't act. */
  actions?: ReactNode
  /** Shown as small muted text under the actions when the deal cannot be won yet. */
  winHint?: string | null
}

// UI only. No i18n, API, auth or navigation knowledge.
export function OpportunityDetailsView({
  opportunity,
  isLoading,
  errorMessage,
  copy,
  statusLabel,
  amountLabel,
  expectedCloseDateLabel,
  leadName,
  ownerName,
  partyName,
  unknownLead,
  unknownOwner,
  unknownParty,
  createdAt,
  updatedAt,
  wonAt,
  lostAt,
  onBack,
  onViewParty,
  actions,
  winHint,
}: OpportunityDetailsViewProps) {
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

  if (!opportunity) {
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
              {opportunity.title}
            </h1>
            <OpportunityStageBadge
              stage={opportunity.stage}
              label={statusLabel}
            />
          </div>
        </div>

        {actions || winHint ? (
          <div className="flex flex-col items-end gap-1">
            {actions ? (
              <div className="flex flex-wrap items-center gap-2">{actions}</div>
            ) : null}
            {winHint ? (
              <p className="text-xs text-muted-foreground">{winHint}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Details */}
        <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.titleLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {opportunity.title}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.amountLabel}
              </dt>
              <dd className="font-medium text-foreground">{amountLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.expectedCloseDateLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {expectedCloseDateLabel}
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
                {copy.leadLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {leadName ?? unknownLead}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.partyLabel}
              </dt>
              <dd className="font-medium text-foreground">
                {partyName ?? unknownParty}
                {partyName && onViewParty ? (
                  <Button
                    type="button"
                    variant="link"
                    className="block h-auto p-0"
                    onClick={onViewParty}
                  >
                    {copy.viewPartyLabel}
                  </Button>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.stageLabel}
              </dt>
              <dd className="font-medium text-foreground">{statusLabel}</dd>
            </div>
            {opportunity.lostReason ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  {copy.lostReasonLabel}
                </dt>
                <dd className="font-medium text-foreground">
                  {opportunity.lostReason}
                </dd>
              </div>
            ) : null}
            {wonAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {copy.wonAtLabel}
                </dt>
                <dd className="text-foreground">{wonAt}</dd>
              </div>
            ) : null}
            {lostAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {copy.lostAtLabel}
                </dt>
                <dd className="text-foreground">{lostAt}</dd>
              </div>
            ) : null}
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

        {/* Stage history (from the deal record; no audit read endpoint exists yet) */}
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
                {copy.timelineCurrentStage}
              </dt>
              <dd className="font-medium text-foreground">
                {statusLabel}
                <span className="block text-xs font-normal text-muted-foreground">
                  {updatedAt}
                </span>
              </dd>
            </div>
            {wonAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {copy.wonAtLabel}
                </dt>
                <dd className="text-foreground">{wonAt}</dd>
              </div>
            ) : null}
            {lostAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {copy.lostAtLabel}
                </dt>
                <dd className="text-foreground">{lostAt}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>
    </div>
  )
}
