import { and, desc, eq } from "@avuny/db"
import {
  organizations,
  plans,
  platformAuditEvents,
  subscriptions,
  type DB,
} from "@avuny/db"
import type { PlatformOrganizationTimelineEntry } from "@avuny/contracts/platform-admin"

/**
 * Subscription timeline (A4-01b, PA-R14). Derived on read, never stored: the subscription rows
 * keep their own timestamps and the platform audit rows keep every back office action on the
 * organization. Only moments that have already happened go on the timeline, so a period end that
 * is still in the future does not read as history. No tenant business rows are touched.
 */

/** Events the subscription rows themselves carry a timestamp for. */
export const TIMELINE_EVENTS = {
  SUBSCRIPTION_CREATED: "subscription_created",
  TRIAL_USED: "trial_used",
  TRIAL_ENDED: "trial_ended",
  PERIOD_STARTED: "period_started",
  PAST_DUE: "past_due",
  CANCELED: "canceled",
} as const

/** The audit resource that back office actions on one organization are written under. */
const AUDIT_RESOURCE = "platform-organization"

/** Newest first, capped so a long-lived organization cannot return an unbounded list (PA-R13). */
const DEFAULT_LIMIT = 50

/**
 * A short factual line from an audit row's `after`, for the screen's muted detail: the override key,
 * the days added, the value set, the admin's reason. Never a secret; the audit table holds none.
 */
export function auditDetail(
  after: Record<string, unknown> | null | undefined
): string | null {
  if (!after) return null
  const parts: string[] = []
  if (typeof after.key === "string") parts.push(after.key)
  if (typeof after.days === "number") parts.push(`+${after.days} days`)
  const value = after.value
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
    parts.push(`= ${String(value)}`)
  if (typeof after.reason === "string") parts.push(after.reason)
  return parts.length > 0 ? parts.join(", ") : null
}

const at = (d: Date | null | undefined, now: Date) =>
  d && d.getTime() <= now.getTime() ? d : null

export async function readOrganizationTimeline(
  db: DB,
  input: { orgId: string; now?: Date; limit?: number }
): Promise<PlatformOrganizationTimelineEntry[]> {
  const now = input.now ?? new Date()
  const limit = input.limit ?? DEFAULT_LIMIT

  const [org] = await db
    .select({ trialUsedAt: organizations.trialUsedAt })
    .from(organizations)
    .where(eq(organizations.id, input.orgId))

  // Every subscription row for the organization, including the canceled and expired history.
  const subs = await db
    .select({
      planCode: plans.code,
      createdAt: subscriptions.createdAt,
      trialEndsAt: subscriptions.trialEndsAt,
      currentPeriodStart: subscriptions.currentPeriodStart,
      pastDueSince: subscriptions.pastDueSince,
      canceledAt: subscriptions.canceledAt,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.orgId, input.orgId))
    .orderBy(desc(subscriptions.createdAt))

  const audits = await db
    .select({
      occurredAt: platformAuditEvents.occurredAt,
      action: platformAuditEvents.action,
      after: platformAuditEvents.after,
    })
    .from(platformAuditEvents)
    .where(
      and(
        eq(platformAuditEvents.resource, AUDIT_RESOURCE),
        eq(platformAuditEvents.resourceId, input.orgId)
      )
    )
    .orderBy(desc(platformAuditEvents.occurredAt))
    .limit(limit)

  const entries: PlatformOrganizationTimelineEntry[] = []
  for (const s of subs) {
    entries.push({
      at: s.createdAt.toISOString(),
      event: TIMELINE_EVENTS.SUBSCRIPTION_CREATED,
      detail: s.planCode,
    })
    const trialEnd = at(s.trialEndsAt, now)
    if (trialEnd)
      entries.push({
        at: trialEnd.toISOString(),
        event: TIMELINE_EVENTS.TRIAL_ENDED,
        detail: s.planCode,
      })
    const periodStart = at(s.currentPeriodStart, now)
    if (periodStart)
      entries.push({
        at: periodStart.toISOString(),
        event: TIMELINE_EVENTS.PERIOD_STARTED,
        detail: s.planCode,
      })
    const pastDue = at(s.pastDueSince, now)
    if (pastDue)
      entries.push({
        at: pastDue.toISOString(),
        event: TIMELINE_EVENTS.PAST_DUE,
        detail: s.planCode,
      })
    const canceled = at(s.canceledAt, now)
    if (canceled)
      entries.push({
        at: canceled.toISOString(),
        event: TIMELINE_EVENTS.CANCELED,
        detail: s.planCode,
      })
  }

  const trialUsed = at(org?.trialUsedAt, now)
  if (trialUsed)
    entries.push({
      at: trialUsed.toISOString(),
      event: TIMELINE_EVENTS.TRIAL_USED,
      detail: null,
    })

  for (const a of audits) {
    entries.push({
      at: a.occurredAt.toISOString(),
      event: a.action,
      detail: auditDetail(a.after),
    })
  }

  entries.sort((a, b) =>
    a.at === b.at ? a.event.localeCompare(b.event) : a.at < b.at ? 1 : -1
  )
  return entries.slice(0, limit)
}
