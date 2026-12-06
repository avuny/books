import { count, eq } from "@avuny/db"
import {
  organizationEntitlements,
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  type DB,
} from "@avuny/db"
import { ENTITLEMENT_LIMIT_CATALOG } from "@avuny/contracts"
import { monthPeriod } from "@avuny/entitlements"
import { z } from "@avuny/zod"
import { readLimitUsage } from "../platform-organization/platform-organization.usage.js"
import { sendTemplated } from "../platform-notification/platform-notification.service.js"
import type { NotificationSender } from "../platform-notification/platform-notification.sender.js"
import { ownerEmail } from "./platform-job.reminders.js"
import type { JobDefinition } from "./platform-job.dispatcher.js"

/**
 * `usage.limit_warning` (PLATFORM-ADMIN-SPEC 7.2, PAC10). Warns an owner once per period when a
 * limit is at or over a percentage of what their plan allows.
 *
 * The counters come from the same reader the organization detail page uses (A4-01), so the email
 * and the panel can never disagree about how much is used. Only limits with a real counter are
 * checked: a cap with no running total reports `used: null` and is skipped rather than reported as
 * zero. The notification log keys the send by organization and period, so two ticks in one month
 * send one message.
 */

const usageParams = z
  .object({
    /** Warn at this percentage of the limit. */
    percent: z.number().int().min(1).max(100),
    /** Where the owner manages the plan. Empty until the tenant app URL is set here. */
    link: z.string().max(300),
  })
  .strict()
  .default({ percent: 80, link: "" })

export interface UsageWarningParams {
  percent: number
  link: string
}

const labelFor = (key: string): string =>
  ENTITLEMENT_LIMIT_CATALOG.find((l) => l.key === key)?.label ?? key

/** Bytes read as MB or GB in the message; everything else is a plain count. */
export function formatLimitValue(key: string, value: number): string {
  if (key !== "limit.storage_bytes") return String(value)
  const mb = value / (1024 * 1024)
  if (mb < 1024) return `${Math.round(mb)} MB`
  return `${(mb / 1024).toFixed(1)} GB`
}

/**
 * One message per organization per period that lists every limit at or over the percentage.
 * Returns how many messages were sent.
 */
export async function sendUsageLimitWarnings(
  db: DB,
  sender: NotificationSender,
  now: Date,
  p: UsageWarningParams
): Promise<number> {
  const rows = await db
    .select({
      orgId: organizations.id,
      orgName: organizations.name,
      timezone: organizations.timezone,
      resolved: organizationEntitlements.resolved,
    })
    .from(organizations)
    .innerJoin(
      organizationEntitlements,
      eq(organizationEntitlements.orgId, organizations.id)
    )
  if (rows.length === 0) return 0

  // Active members are the counter behind limit.users; the ledger holds the other counters.
  const memberRows = await db
    .select({ orgId: organizationUsers.orgId, n: count() })
    .from(organizationUsers)
    .where(eq(organizationUsers.isActive, true))
    .groupBy(organizationUsers.orgId)
  const members = new Map(memberRows.map((r) => [r.orgId, Number(r.n)]))

  // The plan name is only for the message body; a missing subscription is not a reason to skip.
  const planRows = await db
    .select({
      orgId: subscriptions.orgId,
      planName: plans.name,
      status: subscriptions.status,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
  const planName = new Map<string, string>()
  for (const r of planRows) {
    // Prefer a live subscription's plan over a cancelled one's.
    if (!planName.has(r.orgId) || r.status !== "canceled")
      planName.set(r.orgId, r.planName)
  }

  let sent = 0
  for (const r of rows) {
    const stored = r.resolved as { limits?: Record<string, number> } | null
    const limits = Object.entries(stored?.limits ?? {}).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number"
    )
    if (limits.length === 0) continue

    const usage = await readLimitUsage(db, {
      orgId: r.orgId,
      timezone: r.timezone,
      keys: limits.map(([key]) => key),
      activeMembers: members.get(r.orgId) ?? 0,
      now,
    })

    const over = limits.filter(([key, limit]) => {
      const used = usage.get(key)?.used
      if (used === null || used === undefined || limit <= 0) return false
      return (used / limit) * 100 >= p.percent
    })
    if (over.length === 0) continue

    const to = await ownerEmail(db, r.orgId)
    if (!to) continue

    const period = monthPeriod(now, r.timezone)
    const out = await sendTemplated(db, sender, {
      orgId: r.orgId,
      templateKey: "usage.limit_warning",
      periodKey: `usage:${period}`,
      to,
      vars: {
        orgName: r.orgName,
        planName: planName.get(r.orgId) ?? "",
        period,
        limits: over
          .map(
            ([key, limit]) =>
              `${labelFor(key)}: ${formatLimitValue(key, usage.get(key)!.used!)} of ${formatLimitValue(key, limit)}`
          )
          .join(", "),
        link: p.link,
      },
    })
    if (out.status === "sent") sent++
  }
  return sent
}

export const createUsageJobs = (
  sender: () => NotificationSender
): JobDefinition[] => [
  {
    key: "usage.limit_warning",
    description:
      "Emails the owner once per period when a limit is at or over a percentage of the plan.",
    defaultSchedule: "0 6 * * *",
    paramsSchema: usageParams as never,
    defaultParams: { percent: 80, link: "" },
    run: async ({ db, now, params }) =>
      sendUsageLimitWarnings(
        db,
        sender(),
        now,
        params as unknown as UsageWarningParams
      ),
  },
]
