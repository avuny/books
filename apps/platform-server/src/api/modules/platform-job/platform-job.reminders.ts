import { and, eq, isNotNull } from "@avuny/db"
import {
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  userIdentifiers,
  type DB,
} from "@avuny/db"
import { z } from "@avuny/zod"
import { sendTemplated } from "../platform-notification/platform-notification.service.js"
import type { NotificationSender } from "../platform-notification/platform-notification.sender.js"
import type { JobDefinition } from "./platform-job.dispatcher.js"

const DAY_MS = 86_400_000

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

async function ownerEmail(db: DB, orgId: string): Promise<string | null> {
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
    .select({
      id: subscriptions.id,
      orgId: subscriptions.orgId,
      orgName: organizations.name,
      planName: plans.name,
      trialEndsAt: subscriptions.trialEndsAt,
    })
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
    .select({
      id: subscriptions.id,
      orgId: subscriptions.orgId,
      orgName: organizations.name,
      planName: plans.name,
      periodEnd: subscriptions.currentPeriodEnd,
    })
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
]
