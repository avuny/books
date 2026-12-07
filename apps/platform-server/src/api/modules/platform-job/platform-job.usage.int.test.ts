import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import {
  currencies,
  notificationLog,
  organizationEntitlements,
  organizationUsers,
  organizations,
  plans,
  subscriptions,
  timezones,
  userIdentifiers,
  users,
} from "@avuny/db"
import { db } from "../../db.js"
import type {
  NotificationSender,
  OutgoingMessage,
} from "../platform-notification/platform-notification.sender.js"
import { sendUsageLimitWarnings } from "./platform-job.usage.js"

/** PAC10 for usage.limit_warning: at or over the percentage, once per period, real counters only. */
const tag = `u${Date.now()}`
const NOW = new Date("2026-12-10T10:00:00Z")
const sent: OutgoingMessage[] = []
const sender: NotificationSender = {
  send: async (m) => {
    sent.push(m)
  },
}
const P = { percent: 80, link: "https://billing.example" }
let orgId = ""
let planId = ""
const userIds: string[] = []

const setLimits = async (limits: Record<string, number>) => {
  await db
    .insert(organizationEntitlements)
    .values({ orgId, version: 1, resolved: { limits } })
    .onConflictDoUpdate({
      target: organizationEntitlements.orgId,
      set: { resolved: { limits }, computedAt: new Date() },
    })
}

/** A second active member, so limit.users can be crossed with a real count rather than a fake. */
const addMember = async (n: number) => {
  for (let i = 0; i < n; i += 1) {
    const [u] = await db
      .insert(users)
      .values({ name: `Member ${i}`, passwordHash: "x" })
      .returning()
    userIds.push(u!.id)
    await db.insert(organizationUsers).values({
      orgId,
      userId: u!.id,
      type: "managed",
      username: `member${i}`,
    })
  }
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const [owner] = await db
    .insert(users)
    .values({ name: "Owner", passwordHash: "x" })
    .returning()
  userIds.push(owner!.id)
  await db.insert(userIdentifiers).values({
    userId: owner!.id,
    type: "email",
    value: `${tag}@usage.example`,
    isPrimary: true,
    verifiedAt: new Date(),
  })
  const [org] = await db
    .insert(organizations)
    .values({
      code: `usg${tag}`,
      name: `Usage ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgId = org!.id
  await db
    .insert(organizationUsers)
    .values({ orgId, userId: owner!.id, type: "owner", username: "owner" })
  const [plan] = await db
    .insert(plans)
    .values({
      code: `usgplan${tag}`,
      name: `Usage plan ${tag}`,
      tier: 1,
      isPublic: false,
      isPurchasable: false,
    })
    .returning()
  planId = plan!.id
  await db
    .insert(subscriptions)
    .values({ orgId, planId, status: "active" })
    .returning()
  await setLimits({ "limit.users": 2 })
  // The owner plus one managed member is two active members against a limit of two.
  await addMember(1)
})

beforeEach(async () => {
  await db.delete(notificationLog).where(eq(notificationLog.orgId, orgId))
  // Each case starts from the same plan limits: a case that lowers one must not change the next.
  await setLimits({ "limit.users": 2 })
  sent.length = 0
})

afterAll(async () => {
  await db.delete(notificationLog).where(eq(notificationLog.orgId, orgId))
  await db
    .delete(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))
  await db.delete(subscriptions).where(eq(subscriptions.orgId, orgId))
  await db.delete(organizationUsers).where(eq(organizationUsers.orgId, orgId))
  await db.delete(organizations).where(eq(organizations.id, orgId))
  for (const id of userIds)
    await db.delete(userIdentifiers).where(eq(userIdentifiers.userId, id))
  for (const id of userIds) await db.delete(users).where(eq(users.id, id))
  await db.delete(plans).where(eq(plans.id, planId))
})

const mine = () => sent.filter((m) => m.to === `${tag}@usage.example`)

describe("usage.limit_warning", () => {
  it("warns when a limit is at the percentage, naming the limit and the counts", async () => {
    // The handler walks every organization with a snapshot, so the assertions count the messages
    // that reached this fixture's owner rather than the run's total.
    await sendUsageLimitWarnings(db, sender, NOW, P)
    expect(mine()).toHaveLength(1)
    const [mail] = mine()
    expect(mail).toBeTruthy()
    expect(mail!.subject).toContain(`Usage ${tag}`)
    expect(mail!.body).toContain("Users: 2 of 2")
    expect(mail!.body).toContain("2026-12")
  })

  it("reads as a sentence when no billing link is configured yet", async () => {
    await sendUsageLimitWarnings(db, sender, NOW, { percent: 80, link: "" })
    const [mail] = mine()
    expect(mail).toBeTruthy()
    expect(mail!.body).toContain("Users: 2 of 2")
    expect(mail!.body).not.toContain("Review the plan here")
    expect(mail!.body.trimEnd().endsWith(":")).toBe(false)
  })

  it("stays quiet below the percentage", async () => {
    await setLimits({ "limit.users": 5 })
    await sendUsageLimitWarnings(db, sender, NOW, P)
    expect(mine()).toHaveLength(0)
  })

  it("sends once per period even when the job runs twice", async () => {
    await sendUsageLimitWarnings(db, sender, NOW, P)
    await sendUsageLimitWarnings(db, sender, NOW, P)
    expect(mine()).toHaveLength(1)
  })

  it("ignores a limit that has no counter rather than reporting it as zero", async () => {
    await setLimits({ "limit.orgs_per_user": 1 })
    await sendUsageLimitWarnings(db, sender, NOW, P)
    expect(mine()).toHaveLength(0)
  })
})
