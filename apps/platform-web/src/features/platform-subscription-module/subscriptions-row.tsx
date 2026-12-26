// The row header and the row's allowed actions, split out of the screen (#1446) so the third state
// can be tested without the screen's data hooks.
//
// The third state is an organization whose entitlements exist with no subscription row behind them.
// It has no plan, no status and no subscription id, so it gets a plain marker instead of a plan and
// status badge, and no cancel, resume or change control: there is nothing to mutate, and offering
// an action that can only fail with SUBSCRIPTION_NOT_FOUND is worse than offering none.
import { Badge } from "@workspace/ui/components/badge"

/** Statuses where a subscription is still running, so cancel and change plan apply. */
export const LIVE_STATUSES = [
  "created",
  "trialing",
  "active",
  "past_due",
  "canceling",
] as const

export interface SubscriptionRowFacts {
  orgName: string
  orgCode: string
  planName: string | null
  status: string | null
  provider: string | null
  source: "subscription" | "entitlement"
}

export function SubscriptionRowHeader({
  row,
  statusLabel,
  entitlementMarker,
}: {
  row: SubscriptionRowFacts
  /** The translated status. Ignored for an entitlement-only row, which has no status. */
  statusLabel: string
  entitlementMarker: string
}) {
  const entitlementOnly = row.source === "entitlement"
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-medium">{row.orgName}</span>
      <span className="font-mono text-xs text-muted-foreground">
        {row.orgCode}
      </span>
      {entitlementOnly ? (
        <Badge variant="outline">{entitlementMarker}</Badge>
      ) : (
        <>
          {row.planName && <Badge variant="outline">{row.planName}</Badge>}
          {row.status && (
            <Badge
              variant={row.status === "past_due" ? "destructive" : "secondary"}
            >
              {statusLabel}
            </Badge>
          )}
        </>
      )}
      {row.provider && <Badge variant="outline">{row.provider}</Badge>}
    </div>
  )
}

/**
 * Which actions the row offers. The screen renders the actions panel only when one of these is
 * true, so an entitlement-only row renders no cancel, resume or change control at all, whatever
 * permission the admin holds.
 */
export const rowControls = (
  row: Pick<SubscriptionRowFacts, "source" | "status">,
  permissions: { cancel: boolean; resume: boolean; change: boolean }
) => {
  const entitlementOnly = row.source === "entitlement"
  const live =
    row.status !== null &&
    (LIVE_STATUSES as readonly string[]).includes(row.status)
  return {
    entitlementOnly,
    canCancel: !entitlementOnly && live && permissions.cancel,
    canResume:
      !entitlementOnly && row.status === "canceling" && permissions.resume,
    canChange: !entitlementOnly && live && permissions.change,
  }
}
