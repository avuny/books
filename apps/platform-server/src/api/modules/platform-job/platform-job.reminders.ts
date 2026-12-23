import { and, desc, eq, isNotNull, sql } from "@avuny/db"
import {
  invoices,
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  userIdentifiers,
  type DB,
} from "@avuny/db"
import { loadLifecyclePolicy } from "@avuny/entitlements"
import { z } from "@avuny/zod"
import { sendTemplated } from "../platform-notification/platform-notification.service.js"
import type { NotificationSender } from "../platform-notification/platform-notification.sender.js"
import type { JobDefinition } from "./platform-job.dispatcher.js"

const DAY_MS = 86_400_000

/**
 * #1060: each reminder select below reads `name` from both the joined organization and
 * the joined plan. Every joined column here carries an explicit output name so the
 * generated SQL has one unambiguous label per column, per the joined-select rule in
 * AGENTS.md.
 */
export const trialEndingSelect = {
  id: subscriptions.id,
  orgId: subscriptions.orgId,
  orgName: sql<string>`${organizations.name}`.as("org_name"),
  planName: sql<string>`${plans.name}`.as("plan_name"),
  trialEndsAt: subscriptions.trialEndsAt,
}

export const renewalSelect = {
  id: subscriptions.id,
  orgId: subscriptions.orgId,
  orgName: sql<string>`${organizations.name}`.as("org_name"),
  planName: sql<string>`${plans.name}`.as("plan_name"),
  periodEnd: subscriptions.currentPeriodEnd,
}

export const dunningSelect = {
  id: subscriptions.id,
  orgId: subscriptions.orgId,
  orgName: sql<string>`${organizations.name}`.as("org_name"),
  planName: sql<string>`${plans.name}`.as("plan_name"),
  pastDueSince: subscriptions.pastDueSince,
}

/** Days before the date, each one a reminder. Edited in the admin app (PLATFORM-ADMIN-SPEC 7.2). */
const reminderParams = (defaults: number[]) =>
  z
    .object({
      daysBefore: z.array(z.number().int().min(1).max(60)).min(1).max(8),
      /** Where the customer manages billing. Empty until the tenant app URL is set here. */
      link: z.string().max(300),
    })
    .strict()
    .default({ daysBefore: defaults, link: "" })

const daysUntil = (to: Date, now: Date) =>
  Math.ceil((to.getTime() - now.getTime()) / DAY_MS)

export async function ownerEmail(
  db: DB,
  orgId: string
): Promise<string | null> {
  const [row] = await db
    .select({ email: userIdentifiers.value })
    .from(organizationUsers)
    .innerJoin(
      userIdentifiers,
      eq(userIdentifiers.userId, organizationUsers.userId)
    )
    .where(
      and(
        eq(organizationUsers.orgId, orgId),
        eq(organizationUsers.type, "owner"),
        eq(userIdentifiers.type, "email"),
        eq(userIdentifiers.isPrimary, true),
        isNotNull(userIdentifiers.verifiedAt)
      )
    )
  return row?.email ?? null
}

export interface ReminderParams {
  daysBefore: number[]
  link: string
}

/**
 * Trial ending: one message per subscription and day-offset, to the owner's verified primary email.
 * The notification log makes it once-only, so running the job twice a day is safe (PAC10).
 * Returns how many messages were sent.
 */
export async function sendTrialEndingReminders(
  db: DB,
  sender: NotificationSender,
  now: Date,
  p: ReminderParams
): Promise<number> {
  const rows = await db
    .select(trialEndingSelect)
    .from(subscriptions)
    .innerJoin(organizations, eq(organizations.id, subscriptions.orgId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.status, "trialing"),
        isNotNull(subscriptions.trialEndsAt)
      )
    )
  let sent = 0
  for (const r of rows) {
    const left = daysUntil(r.trialEndsAt!, now)
    if (left < 1 || !p.daysBefore.includes(left)) continue
    const to = await ownerEmail(db, r.orgId)
    if (!to) continue
    const out = await sendTemplated(db, sender, {
      orgId: r.orgId,
      templateKey: "trial.ending_reminder",
      periodKey: `trial:${r.id}:${left}`,
      to,
      vars: {
        orgName: r.orgName,
        planName: r.planName,
        daysLeft: String(left),
        amount: "",
        link: p.link,
      },
    })
    if (out.status === "sent") sent++
  }
  return sent
}

/** Renewal: active subscriptions with a period end that are not set to cancel. Once per period end and offset. */
export async function sendRenewalReminders(
  db: DB,
  sender: NotificationSender,
  now: Date,
  p: ReminderParams
): Promise<number> {
  const rows = await db
    .select(renewalSelect)
    .from(subscriptions)
    .innerJoin(organizations, eq(organizations.id, subscriptions.orgId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.status, "active"),
        eq(subscriptions.cancelAtPeriodEnd, false),
        isNotNull(subscriptions.currentPeriodEnd)
      )
    )
  let sent = 0
  for (const r of rows) {
    const left = daysUntil(r.periodEnd!, now)
    if (left < 1 || !p.daysBefore.includes(left)) continue
    const to = await ownerEmail(db, r.orgId)
    if (!to) continue
    const out = await sendTemplated(db, sender, {
      orgId: r.orgId,
      templateKey: "subscription.renewal_reminder",
      periodKey: `renewal:${r.id}:${r.periodEnd!.toISOString().slice(0, 10)}:${left}`,
      to,
      vars: {
        orgName: r.orgName,
        planName: r.planName,
        daysLeft: String(left),
        amount: "",
        link: p.link,
      },
    })
    if (out.status === "sent") sent++
  }
  return sent
}

export interface DunningParams {
  /** Days after the payment failed on which a message goes out. Edited in the admin app. */
  steps: number[]
  link: string
}

const dunningParams = z
  .object({
    steps: z.array(z.number().int().min(0).max(60)).min(1).max(8),
    link: z.string().max(300),
  })
  .strict()
  .default({ steps: [0, 3, 6], link: "" })

/**
 * Past-due subscriptions: one `payment.failed` message to the owner per step (days since the payment
 * failed), until the grace period ends. `daysLeft` is what remains of the grace period. The
 * notification log makes each step once-only, and a recovered payment clears `pastDueSince`, so the
 * messages stop by themselves. Returns how many messages were sent.
 */
export async function sendDunningMessages(
  db: DB,
  sender: NotificationSender,
  now: Date,
  p: DunningParams
): Promise<number> {
  const { graceDays } = await loadLifecyclePolicy(db)
  const rows = await db
    .select(dunningSelect)
    .from(subscriptions)
    .innerJoin(organizations, eq(organizations.id, subscriptions.orgId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.status, "past_due"),
        isNotNull(subscriptions.pastDueSince)
      )
    )
  let sent = 0
  for (const r of rows) {
    const elapsed = Math.floor(
      (now.getTime() - r.pastDueSince!.getTime()) / DAY_MS
    )
    const left = graceDays - elapsed
    // The latest step already reached is the one to send; older steps were sent before (logged).
    const reached = p.steps.filter((d) => d <= elapsed)
    if (elapsed < 0 || left < 0 || reached.length === 0) continue
    const step = Math.max(...reached)
    const to = await ownerEmail(db, r.orgId)
    if (!to) continue
    const [inv] = await db
      .select({ currency: invoices.currency, totalMinor: invoices.totalMinor })
      .from(invoices)
      .where(and(eq(invoices.orgId, r.orgId), eq(invoices.status, "open")))
      .orderBy(desc(invoices.createdAt))
      .limit(1)
    const out = await sendTemplated(db, sender, {
      orgId: r.orgId,
      templateKey: "payment.failed",
      periodKey: `dunning:${r.id}:${r.pastDueSince!.toISOString().slice(0, 10)}:${step}`,
      to,
      vars: {
        orgName: r.orgName,
        planName: r.planName,
        daysLeft: String(left),
        amount: inv
          ? `${inv.currency} ${(inv.totalMinor / 100).toFixed(2)}`
          : "",
        link: p.link,
      },
    })
    if (out.status === "sent") sent++
  }
  return sent
}

export const createReminderJobs = (
  sender: () => NotificationSender
): JobDefinition[] => [
  {
    key: "trial.ending_reminder",
    description: "Emails the owner before a trial ends, once per day-offset.",
    defaultSchedule: "0 * * * *",
    paramsSchema: reminderParams([7, 3, 1]) as never,
    defaultParams: { daysBefore: [7, 3, 1], link: "" },
    run: async ({ db, now, params }) =>
      sendTrialEndingReminders(
        db,
        sender(),
        now,
        params as unknown as ReminderParams
      ),
  },
  {
    key: "subscription.renewal_reminder",
    description:
      "Emails the owner before a subscription renews, once per period.",
    defaultSchedule: "0 * * * *",
    paramsSchema: reminderParams([7]) as never,
    defaultParams: { daysBefore: [7], link: "" },
    run: async ({ db, now, params }) =>
      sendRenewalReminders(
        db,
        sender(),
        now,
        params as unknown as ReminderParams
      ),
  },
  {
    key: "payment.failed_dunning",
    description:
      "Emails the owner on each configured day after a payment fails, until the grace period ends.",
    defaultSchedule: "0 * * * *",
    paramsSchema: dunningParams as never,
    defaultParams: { steps: [0, 3, 6], link: "" },
    run: async ({ db, now, params }) =>
      sendDunningMessages(
        db,
        sender(),
        now,
        params as unknown as DunningParams
      ),
  },
]
